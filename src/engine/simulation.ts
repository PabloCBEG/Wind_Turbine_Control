/**
 * Dinámica del rotor y de la transmisión: dos masas unidas por un eje flexible.
 *   J_r·dω_r/dt = Q_aero − Q_eje        J_g·dω_g/dt = Q_eje − pérdidas − N·Q_gen        Q_eje = K·θ + D·(ω_r − ω_g)
 * con ω_g, la velocidad del generador, referida al eje lento.
 * El control actúa una vez por paso y el movimiento se integra con Runge-Kutta 4 de paso fijo.
 * Módulo puro y reproducible: el mismo estado y las mismas entradas dan siempre el mismo resultado. Unidades SI.
 */
import { BRAKE, CONTROL, DEG, MONITOR, NREL, PROTECTION, STOP_PITCH_RATE, THERMAL, TRANSFORMER, VANE_OFFSET, WIND, YAW } from '../model/turbine';
import { bladeLoads, coefficients, rotorLoads, windPower, type Section, type Wind } from './aero';
import { compensated, DAMPING, gearboxLoss, resisting, STIFFNESS } from './drivetrain';
import { Electrical, transformer, type ElectricalState, type Scope } from './electrical';
import { generator } from './generator';
import { Monitor, type Alarm } from './monitor';
import { bendBlade, FLAP, loadAlong, towerStress } from './structure';
import { TOWER_DAMPING, TOWER_MASS, TOWER_STIFFNESS } from './tower';
import { fluctuation, sigma } from './turbulence';
import { controlStep, generatorTorque, integralFor, NREL_TUNING, type ControllerState, type Tuning } from './control';

/** Paso de integración, s. */
export const STEP = 0.02;
const GENERATOR_INERTIA = NREL.generatorInertia;
const ROTOR_INERTIA = NREL.drivetrainInertia - GENERATOR_INERTIA * NREL.gearRatio ** 2;

/** Orden del operador. */
export type Order = 'marcha' | 'paro' | 'emergencia';
/** Averías que se pueden provocar, de una en una. */
export type Fault = 'pala' | 'veleta' | 'multiplicadora' | 'generador' | 'red';
export interface Inputs extends Tuning {
  order: Order;
  /** Viento pedido a la altura del buje, m/s. El viento real se acerca a él a 1 m/s cada segundo. */
  wind: number; shear: number; density: number;
  /** Intensidad de turbulencia de referencia de IEC 61400-1: 0,16 en la clase A, 0,14 en la B y 0,12 en la C. */
  turbulence: number;
  fault: Fault | null;
  /** Dirección del viento, °, en el mismo sentido que la orientación de la góndola. */
  direction: number;
  autoYaw: boolean;
  /** Orientación pedida a mano para la góndola, °. Solo actúa con autoYaw = false. */
  yaw: number;
  autoPitch: boolean;
  /** Paso pedido a mano, °. Solo actúa con autoPitch = false. */
  pitch: number;
  /** Potencia reactiva pedida en bornes, Mvar. Positiva si se entrega a la red. */
  reactive: number;
  /** Cambios de diseño, solo para ensayos: relación de la multiplicadora y factores de inercia del rotor y de resistencia. */
  gearRatio: number; rotorInertia: number; resistance: number;
  /** Recorte del empuje máximo, de 0 a 0,25: cerca del viento nominal las palas se giran un poco antes de lo necesario. */
  shaving: number;
}
export const DEFAULTS: Inputs = { wind: 8, shear: 0.2, density: 1.225, direction: 0, autoYaw: true, yaw: 0, order: 'marcha', turbulence: 0, fault: null, ...NREL_TUNING, autoPitch: true, pitch: 0, reactive: 0, gearRatio: NREL.gearRatio, rotorInertia: 1, resistance: 1, shaving: 0 };

export type Trip = 'sobrevelocidad' | 'viento' | 'orientacion' | 'emergencia' | 'red' | 'aceite' | 'devanado' | 'vibracion' | 'paso';
export type Status = 'sin-produccion' | 'arrancando' | 'parando' | 'parado' | 'conectando' | 'parcial' | 'nominal' | 'parada';

/** Ráfaga extrema de operación de IEC 61400-1, clase I, turbulencia B: baja, sube y vuelve en 10,5 s. */
export const GUST_TIME = 10.5;
export function gustAmplitude(speed: number): number {
  const sigma = 0.14 * (0.75 * speed + 5.6), extreme1year = 0.8 * 1.4 * 50;
  return Math.max(0, Math.min(1.35 * (extreme1year - speed), (3.3 * sigma) / (1 + (0.1 * 2 * NREL.tipRadius) / 42)));
}
export const gustSpeed = (speed: number, t: number) => (t < 0 || t > GUST_TIME ? speed
  : speed - 0.37 * gustAmplitude(speed) * Math.sin((3 * Math.PI * t) / GUST_TIME) * (1 - Math.cos((2 * Math.PI * t) / GUST_TIME)));

export interface Sample {
  time: number; wind: number; omega: number; azimuth: number; pitch: number;
  /** Velocidad del generador, rad/s en el eje rápido. */
  generatorSpeed: number;
  /** Par aerodinámico, par en el eje lento y torsión de este, rad. */
  torque: number; shaftTorque: number; twist: number;
  thrust: number; generatorTorque: number; bending: number;
  windPower: number; rotorPower: number; gearboxLoss: number;
  /** Potencia en bornes del generador, con sus pérdidas y las del convertidor descontadas. Es la que NREL fija en 5 MW. */
  electricPower: number;
  /** Lo que llega a la red de media tensión tras el transformador, W y var. */
  transformerLoss: number; exportPower: number; exportReactive: number;
  generator: ElectricalState;
  /** Paso de cada pala, rad: solo difieren si falla un accionamiento. */
  pitches: number[];
  /** Desplazamiento de la góndola hacia sotavento, m; su aceleración y el valor eficaz de esta, m/s². */
  sway: number; acceleration: number; vibration: number;
  /** Primera pala: desplazamiento de la punta a favor del viento, m, y deformación unitaria máxima. Torre: tensión en la base, Pa. */
  tipDeflection: number; flapAcceleration: number;
  /** Flexión de cada pala en su primer modo, m en la punta. Es la que se dibuja. */
  flap: number[];
  bladeStrain: number; towerStress: number;
  /** Aceite de la multiplicadora y devanados del generador, °C. */
  oil: number; winding: number;
  /** Error de orientación que indica la veleta, °. Con la veleta averiada no es el real. */
  measuredYaw: number;
  /** Potencia media entre la que da la curva para el viento medido; null sin producción estable. */
  production: number | null;
  alarms: Alarm[];
  /** Orientación de la góndola y dirección del viento, °, y sentido en que giran los motores: -1, 0 o 1. */
  heading: number; direction: number; yawing: number;
  /** Par del freno mecánico en el eje rápido, N·m. */
  brakeTorque: number;
  /** null cuando no hay viento con el que comparar. */
  cp: number | null; tsr: number | null;
  status: Status; trip: Trip | null;
}
export interface Energy { aero: number; generator: number; gearbox: number; damping: number; brake: number; stored: number }

/** Error de orientación en régimen permanente, rad. */
const misalignment = (i: Inputs) => (i.autoYaw ? 0 : i.yaw - i.direction) * DEG;
const toWind = (i: Inputs, speed = i.wind): Wind => ({ speed: Math.max(0, speed), shear: i.shear, density: i.density });

const cosTilt = Math.cos(NREL.shaftTilt * DEG);
const coefficientsThrust = (i: Inputs, s: { omega: number; pitch: number }) => (i.wind > 0.5 ? coefficients(toWind(i), s.omega, s.pitch, misalignment(i)).thrust : 0);

/**
 * Paso mínimo para que el empuje medio no pase de (1 − recorte) veces su máximo, según el viento. Se calcula una vez por recorte
 * a la velocidad que tendría el rotor sin él.
 */
const floors = new Map<string, number[]>();
const FLOOR = { from: 6, step: 0.5, count: 25 };
function minPitch(i: Inputs, wind: number): number {
  if (i.shaving <= 0) return 0;
  const key = `${i.shaving}/${i.shear}/${i.density}`;
  let c = floors.get(key);
  if (!c) {
    const base: Inputs = { ...DEFAULTS, shear: i.shear, density: i.density }, at = (k: number) => toWind(base, FLOOR.from + k * FLOOR.step);
    const points = Array.from({ length: FLOOR.count }, (_, k) => { const s = steadyState({ ...base, wind: at(k).speed }); return { ...s, thrust: coefficients(at(k), s.omega, s.pitch).thrust }; });
    const limit = (1 - i.shaving) * Math.max(...points.map((p) => p.thrust));
    c = points.map((p, k) => {
      if (p.thrust <= limit) return 0; // aquí ya basta con el control normal
      let lo = p.pitch, hi = p.pitch + 15 * DEG;
      for (let n = 0; n < 16; n++) { const m = (lo + hi) / 2; if (coefficients(at(k), p.omega, m).thrust > limit) lo = m; else hi = m; }
      return hi;
    });
    if (floors.size > 40) floors.clear();
    floors.set(key, c);
  }
  const k = Math.min(FLOOR.count - 1.001, Math.max(0, (wind - FLOOR.from) / FLOOR.step)), n = Math.floor(k);
  return c[n] + (k - n) * (c[n + 1] - c[n]);
}

/** Punto estacionario del control automático para unas condiciones, resuelto directamente (sin integrar en el tiempo). */
export function steadyState(inputs: Inputs): { omega: number; pitch: number } {
  const wind = toWind(inputs), yaw = misalignment(inputs), N = inputs.gearRatio, rated = CONTROL.ratedSpeed / N;
  const manual = inputs.autoPitch ? minPitch(inputs, inputs.wind) : inputs.pitch * DEG;
  if (inputs.order !== 'marcha') return { omega: 0, pitch: CONTROL.maxPitch };
  if (wind.speed < 0.5) return { omega: 0, pitch: manual };
  const excess = (omega: number, pitch: number) => coefficients(wind, omega, pitch, yaw).torque - resisting(generatorTorque(omega * N, false, inputs.torqueGain), N);
  const root = (f: (x: number) => number, lo: number, hi: number) => { // f decreciente
    for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m; }
    return (lo + hi) / 2;
  };
  if (excess(rated, manual) <= 0 || !inputs.autoPitch) {
    // El par del rotor cae con la velocidad por encima de la TSR óptima: se busca el cruce desde arriba.
    let hi = inputs.autoPitch ? rated : rated * 1.6, lo = hi;
    while (lo > 0.02 && excess(lo, manual) <= 0) { hi = lo; lo *= 0.93; }
    return { omega: lo <= 0.02 ? 0 : root((w) => excess(w, manual), lo, hi), pitch: manual };
  }
  // Tras el punto nominal el par baja de forma monótona con el paso en el intervalo útil.
  let lo = manual, hi = manual;
  while (hi < 60 * DEG && excess(rated, hi) > 0) { lo = hi; hi += 1 * DEG; }
  return { omega: rated, pitch: root((p) => excess(rated, p), lo, hi) };
}

/** Curva de potencia: puntos estacionarios de este mismo modelo, no datos copiados. */
export function powerPoint(inputs: Inputs) {
  const s = steadyState(inputs);
  const c = s.omega > 0 ? coefficients(toWind(inputs), s.omega, s.pitch, misalignment(inputs)) : { power: 0, thrust: 0, cp: 0 };
  const N = inputs.gearRatio, g = generator(compensated(generatorTorque(s.omega * N, false, inputs.torqueGain), N), s.omega * N, inputs.resistance, inputs.reactive * 1e6);
  return { wind: inputs.wind, ...s, electric: g.gridPower, slip: g.slip, thrust: c.thrust, cp: c.cp, available: windPower(toWind(inputs)) };
}

/** Potencia esperada para un viento, de la curva de esta turbina sana y bien orientada. Se guarda para no repetir el cálculo. */
const curves = new Map<string, number[]>();
function expectedPower(i: Inputs, wind: number): number {
  const key = `${i.shear}/${i.density}/${i.shaving}`;
  let c = curves.get(key);
  if (!c) { c = Array.from({ length: 27 }, (_, v) => (v < 3 ? 0 : powerPoint({ ...DEFAULTS, shear: i.shear, density: i.density, shaving: i.shaving, wind: v }).electric)); if (curves.size > 20) curves.clear(); curves.set(key, c); }
  const k = Math.min(25.999, Math.max(0, wind)), n = Math.floor(k);
  return c[n] + (k - n) * (c[n + 1] - c[n]);
}

/** Rotor, generador, torsión, azimut, góndola y su velocidad, flexión de cada pala y su velocidad. */
type State = number[];

export class Simulation {
  inputs: Inputs;
  /** `omega`: rotor. `omegaGen`: generador, referido al eje lento. */
  time = 0; omega = 0; omegaGen = 0; twist = 0; azimuth = 0; trip: Trip | null = null;
  /** Orientación de la góndola, dirección real del viento (°) y sentido de giro de los motores. */
  heading = 0; direction = 0; yawing = 0;
  /** Freno mecánico, de 0 (suelto) a 1 (aplicado). */
  brake = 0;
  /** Flexión de la torre: desplazamiento de la góndola, m, y velocidad. Temperaturas, °C. */
  sway = 0; swayRate = 0; oil: number = THERMAL.ambient; winding: number = THERMAL.ambient;
  /** Flexión de cada pala en su primer modo: desplazamiento de la punta, m, velocidad y aceleración. */
  flap = [0, 0, 0]; flapRate = [0, 0, 0]; private flapAcceleration = [0, 0, 0];
  monitor = new Monitor();
  controller: ControllerState = { filteredSpeed: 0, integral: 0, torque: 0, pitch: 0 };
  /** Energía acumulada desde el inicio, J. `stored` es la variación de energía de giro y de torsión del eje. */
  energy: Energy = { aero: 0, generator: 0, gearbox: 0, damping: 0, brake: 0, stored: 0 };
  private electrical: Electrical; private wantsGrid = false;
  private gustStart = -Infinity; private windAverage: number; private meanWind: number; private stored0: number; private yawError = 0;
  private distance = 0; private stuck: number | null = null; private acceleration = 0; private accelMean = 0; private accelSquare = 0; private pitchLag = 0;
  private output: { real: number; expected: number } | null = null;

  constructor(inputs: Partial<Inputs> = {}) {
    this.inputs = { ...DEFAULTS, ...inputs };
    const s = steadyState(this.inputs), speed = s.omega * this.inputs.gearRatio, law = generatorTorque(speed, false, this.inputs.torqueGain);
    this.direction = this.inputs.direction; this.heading = this.inputs.autoYaw ? this.direction : this.inputs.yaw;
    this.yawError = this.heading - this.direction;
    this.omega = this.omegaGen = s.omega;
    this.twist = s.omega > 0 ? resisting(law, this.inputs.gearRatio) / STIFFNESS : 0;
    this.stored0 = this.stored;
    this.meanWind = this.inputs.wind;
    this.windAverage = Math.min(this.inputs.wind, WIND.cutOut);
    this.controller = { filteredSpeed: speed, integral: integralFor(s.pitch, this.inputs.ki), torque: law, pitch: s.pitch };
    this.electrical = new Electrical(this.inputs.resistance);
    const torque = compensated(law, this.inputs.gearRatio);
    if (torque > 0) { this.wantsGrid = true; this.electrical.settle(torque, speed, this.inputs.reactive * 1e6); }
    this.sway = (coefficientsThrust(this.inputs, s) * cosTilt) / TOWER_STIFFNESS;
    this.flap = rotorLoads(toWind(this.inputs), s.omega, s.pitch, misalignment(this.inputs), 0).blades.map((b) => (b.modal + FLAP.cone * s.omega ** 2) / (FLAP.stiffness + FLAP.centrifugal * s.omega ** 2));
    this.nominal = this.electrical.sample.gridPower > 0.98 * CONTROL.ratedPower;
    const { oil, winding } = this.heat();
    this.oil = THERMAL.ambient + oil / THERMAL.oil.conductance; this.winding = THERMAL.ambient + winding / THERMAL.winding.conductance;
  }

  private get rotorInertia() { return ROTOR_INERTIA * this.inputs.rotorInertia; }
  private get generatorInertia() { return GENERATOR_INERTIA * this.inputs.gearRatio ** 2; }
  private get stored() { return 0.5 * (this.rotorInertia * this.omega ** 2 + this.generatorInertia * this.omegaGen ** 2 + STIFFNESS * this.twist ** 2); }
  /** Velocidad del eje rápido, rad/s. Es la que mide el control. */
  get generatorSpeed() { return this.omegaGen * this.inputs.gearRatio; }

  set(patch: Partial<Inputs>) {
    const before = this.inputs; this.inputs = { ...before, ...patch };
    if (this.inputs.fault !== before.fault) this.stuck = this.inputs.fault === 'pala' ? this.controller.pitch : null;
    // Al cambiar Ki el integrador se reajusta para que las palas no salten.
    if (this.inputs.ki !== before.ki) this.controller = { ...this.controller, integral: integralFor(this.controller.pitch, this.inputs.ki) };
  }
  gust() { if (this.time - this.gustStart > GUST_TIME) this.gustStart = this.time; }
  /** Tras una protección solo se puede rearmar con el rotor lento, el viento por debajo del de parada y la góndola orientada. */
  get canRearm() {
    const cleared = { red: this.inputs.fault !== 'red', paso: this.inputs.fault !== 'pala', aceite: this.oil < THERMAL.oil.warning, devanado: this.winding < THERMAL.winding.warning,
      vibracion: this.rms < MONITOR.vibration.warning, emergencia: this.generatorSpeed < 0.05 * CONTROL.ratedSpeed, sobrevelocidad: true, viento: true, orientacion: true };
    return !!this.trip && this.windAverage < WIND.cutOut && this.generatorSpeed < CONTROL.cutInSpeed && Math.abs(this.yawError) < PROTECTION.misalignment && cleared[this.trip];
  }
  rearm() {
    if (!this.canRearm) return;
    this.trip = null; this.controller.integral = integralFor(this.controller.pitch, this.inputs.ki);
    if (this.inputs.order === 'emergencia') this.inputs = { ...this.inputs, order: 'paro' };
  }

  /** Motores de orientación: velocidad fija, con banda muerta en automático para no moverlos por cada cambio de viento. */
  private orient(dt: number) {
    const i = this.inputs, turn = YAW.windRate * dt;
    this.direction += Math.min(turn, Math.max(-turn, i.direction - this.direction));
    const error = this.vane;
    this.yawError += (error - this.yawError) * (1 - Math.exp(-dt / YAW.average));
    if (i.autoYaw) {
      if (this.yawing === 0 && Math.abs(this.yawError) > YAW.start) this.yawing = -Math.sign(this.yawError);
      else if (this.yawing !== 0 && this.yawing * error > -YAW.stop) this.yawing = 0;
      this.heading += this.yawing * YAW.rate * dt;
    } else {
      const gap = i.yaw - this.heading, reach = YAW.rate * dt;
      this.yawing = Math.abs(gap) < 1e-9 ? 0 : Math.sign(gap);
      this.heading = Math.abs(gap) <= reach ? i.yaw : this.heading + this.yawing * reach;
    }
  }

  private meanAt(t: number) {
    const reach = WIND.rate * (t - this.time), gap = this.inputs.wind - this.meanWind;
    return this.meanWind + Math.min(reach, Math.max(-reach, gap));
  }
  /** Viento a la altura del buje en un instante del paso actual. */
  windAt(t: number) {
    const mean = this.meanAt(t), steady = gustSpeed(mean, t - this.gustStart), { turbulence } = this.inputs;
    // Con el viento en calma no hay remolinos que arrastrar.
    return turbulence > 0 && mean > 0 ? Math.max(0, steady + Math.min(1, mean / 3) * sigma(turbulence, mean) * fluctuation(this.distance + mean * (t - this.time))) : steady;
  }
  /** Error de orientación que mide la veleta, °. */
  private get vane() { return this.heading - this.direction + (this.inputs.fault === 'veleta' ? VANE_OFFSET : 0); }
  private get pitches() { const { pitch } = this.controller; return [this.stuck ?? pitch, pitch, pitch]; }
  /** Valor eficaz de la aceleración de la góndola, sin su media. */
  private get rms() { return Math.sqrt(Math.max(0, this.accelSquare - this.accelMean ** 2)); }
  /** Calor que recibe cada equipo, W. */
  private heat() {
    const shaft = STIFFNESS * this.twist + DAMPING * (this.omega - this.omegaGen), l = this.electrical.sample.losses;
    return { oil: Math.max(0, gearboxLoss(shaft, this.omegaGen) * this.omegaGen), winding: l.windage + l.statorCopper + l.rotorCopper + l.iron };
  }

  /** Temperaturas, vibración, producción y avisos. */
  private watch(dt: number) {
    const { fault } = this.inputs, q = this.heat(), { oil, winding, failed, ambient } = THERMAL;
    const relax = (T: number, heat: number, c: { capacity: number; conductance: number }, broken: boolean) => {
      const h = c.conductance * (broken ? failed : 1), end = ambient + heat / h;
      return end + (T - end) * Math.exp((-h * dt) / c.capacity);
    };
    this.oil = relax(this.oil, q.oil, oil, fault === 'multiplicadora'); this.winding = relax(this.winding, q.winding, winding, fault === 'generador');
    const a = 1 - Math.exp(-dt / MONITOR.vibration.average);
    this.accelMean += a * (this.acceleration - this.accelMean); this.accelSquare += a * (this.acceleration ** 2 - this.accelSquare);
    this.pitchLag = Math.abs(this.pitches[0] - this.controller.pitch) / DEG;
    if (this.electrical.breaker === 'cerrado' && !this.trip && this.inputs.order === 'marcha') {
      const real = this.electrical.sample.gridPower, expected = expectedPower(this.inputs, this.windAt(this.time)), b = dt / MONITOR.productionAverage;
      this.output ??= { real: expected, expected };
      this.output.real += b * (real - this.output.real); this.output.expected += b * (expected - this.output.expected);
    } else this.output = null;
    this.monitor.update(this.time, { oil: this.oil, winding: this.winding, vibration: this.rms, speed: this.generatorSpeed / CONTROL.ratedSpeed, yaw: this.yawError, production: this.production, pitchError: this.pitchLag });
  }
  private get production() { return this.output && this.output.expected > 3e5 ? this.output.real / this.output.expected : null; }
  private get status(): Status {
    const g = this.electrical, speed = this.generatorSpeed;
    if (this.trip) return 'parada';
    if (this.inputs.order !== 'marcha') return speed > 0.1 * CONTROL.ratedSpeed ? 'parando' : 'parado';
    if (g.breaker === 'magnetizando') return 'conectando';
    if (g.breaker !== 'cerrado') return this.windAverage >= WIND.cutIn && this.inputs.autoPitch ? 'arrancando' : 'sin-produccion';
    return this.nominal ? 'nominal' : 'parcial';
  }
  /** Con dos umbrales, para que la turbulencia no lo haga cambiar sin parar. */
  private nominal = false;
  private wind(t: number) { return toWind(this.inputs, this.windAt(t)); }

  step(dt = STEP) {
    this.orient(dt);
    const yaw = (this.heading - this.direction) * DEG;
    this.windAverage += (this.windAt(this.time) - this.windAverage) * (1 - Math.exp(-dt / PROTECTION.windAverage));
    const { fault } = this.inputs;
    if (fault === 'red') this.electrical.open();
    if (!this.trip) {
      if (this.inputs.order === 'emergencia') this.trip = 'emergencia';
      else if (this.generatorSpeed > PROTECTION.overspeed * CONTROL.ratedSpeed) this.trip = 'sobrevelocidad';
      else if (this.windAverage > WIND.cutOut) this.trip = 'viento';
      else if (Math.abs(this.yawError) > PROTECTION.misalignment) this.trip = 'orientacion';
      else if (fault === 'red') this.trip = 'red';
      else if (this.pitchLag > MONITOR.pitchError) this.trip = 'paso';
      else if (this.oil > THERMAL.oil.trip) this.trip = 'aceite';
      else if (this.winding > THERMAL.winding.trip) this.trip = 'devanado';
      else if (this.rms > MONITOR.vibration.trip) this.trip = 'vibracion';
      if (this.trip) this.monitor.note({ time: this.time, kind: 'parada', code: this.trip });
    }
    // El freno solo actúa en emergencia y queda puesto hasta rearmar.
    this.brake = this.trip === 'emergencia' ? Math.min(1, this.brake + dt / BRAKE.time) : 0;
    const stopping = this.inputs.order !== 'marcha';
    const mode = this.trip ? { auto: false as const, target: CONTROL.maxPitch }
      : stopping ? { auto: false as const, target: CONTROL.maxPitch, rate: STOP_PITCH_RATE }
      : this.inputs.autoPitch ? { auto: true as const } : { auto: false as const, target: this.inputs.pitch * DEG };
    this.controller = controlStep(this.controller, this.generatorSpeed, mode, !this.trip && this.electrical.breaker === 'cerrado', dt, this.inputs, minPitch(this.inputs, this.windAverage));
    // Conecta al alcanzar la velocidad mínima y desconecta algo por debajo, para no entrar y salir sin parar.
    this.wantsGrid = !this.trip && fault !== 'red' && !(stopping && !this.wantsGrid) && this.controller.filteredSpeed > CONTROL.cutInSpeed * (this.wantsGrid ? 0.97 : 1);

    const { pitches } = this, t = this.time;
    const demand = { torque: compensated(this.controller.torque, this.inputs.gearRatio), reactive: this.inputs.reactive * 1e6, enable: this.wantsGrid };
    const Qg = this.electrical.step(dt, this.generatorSpeed, demand) * this.inputs.gearRatio;
    const Jr = this.rotorInertia, Jg = this.generatorInertia, e = this.energy, held = this.brake * BRAKE.torque * this.inputs.gearRatio;
    // Derivadas del estado y potencias instantáneas de cada término del balance de energía.
    const rates = ([wr, wg, twist, azimuth, sway, swayRate, ...y]: State, time: number) => {
      // La góndola se mueve: el rotor ve el viento menos su propia velocidad, y eso amortigua la torre.
      const w = this.wind(time), l = rotorLoads({ ...w, speed: Math.max(0, w.speed - swayRate) }, Math.max(0, wr), pitches, yaw, azimuth, false, y.slice(3)), aero = l.torque;
      const push = (l.thrust * cosTilt - TOWER_DAMPING * swayRate - TOWER_STIFFNESS * sway) / TOWER_MASS;
      const bend = l.blades.map((b, i) => (b.modal + FLAP.cone * wr * wr - FLAP.damping * y[3 + i] - (FLAP.stiffness + FLAP.centrifugal * wr * wr) * y[i]) / FLAP.mass);
      const shaft = STIFFNESS * twist + DAMPING * (wr - wg), loss = gearboxLoss(shaft, wg);
      // El freno, como todo rozamiento, solo se opone: con el eje parado iguala al par que llega, hasta su máximo.
      const brake = wg > 1e-4 ? held : Math.min(held, Math.max(0, shaft - loss - Qg));
      let accel = (shaft - loss - brake - Qg) / Jg;
      if (wg <= 0 && accel < 0) accel = 0; // parada, la transmisión no gira hacia atrás
      return { d: [(aero - shaft) / Jr, accel, wr - wg, wr, swayRate, push, y[3], y[4], y[5], ...bend] as State, p: [aero * wr, Qg * wg, loss * wg, DAMPING * (wr - wg) ** 2, brake * wg] };
    };
    const x: State = [this.omega, this.omegaGen, this.twist, this.azimuth, this.sway, this.swayRate, ...this.flap, ...this.flapRate];
    const at = (k: State, h: number) => x.map((v, i) => v + h * k[i]) as State;
    const k1 = rates(x, t), k2 = rates(at(k1.d, dt / 2), t + dt / 2), k3 = rates(at(k2.d, dt / 2), t + dt / 2), k4 = rates(at(k3.d, dt), t + dt);
    const sum = (a: number, b: number, c: number, d: number) => (dt / 6) * (a + 2 * b + 2 * c + d);
    const y = x.map((v, i) => v + sum(k1.d[i], k2.d[i], k3.d[i], k4.d[i])) as State;
    [this.omega, this.omegaGen, this.twist, this.azimuth, this.sway, this.swayRate] = y;
    this.flapAcceleration = [9, 10, 11].map((i) => (y[i] - x[i]) / dt); this.flap = y.slice(6, 9); this.flapRate = y.slice(9);
    this.acceleration = (y[5] - x[5]) / dt;
    this.omegaGen = Math.max(0, this.omegaGen);
    const [aero, gen, gear, damp, brake] = k1.p.map((_, i) => sum(k1.p[i], k2.p[i], k3.p[i], k4.p[i]));
    e.aero += aero; e.generator += gen; e.gearbox += gear; e.damping += damp; e.brake += brake; e.stored = this.stored - this.stored0;
    this.distance += this.meanWind * dt; this.meanWind = this.meanAt(t + dt);
    this.time = t + dt;
    const p = this.electrical.sample.gridPower / CONTROL.ratedPower; this.nominal = p > (this.nominal ? 0.94 : 0.98);
    this.watch(dt); this.monitor.state(this.time, this.status);
  }

  run(seconds: number, dt = STEP) { for (let i = Math.round(seconds / dt); i > 0; i--) this.step(dt); }

  sample(): Sample {
    const w = this.wind(this.time), { pitch } = this.controller, speed = this.generatorSpeed;
    const l = rotorLoads({ ...w, speed: Math.max(0, w.speed - this.swayRate) }, Math.max(0, this.omega), this.pitches, (this.heading - this.direction) * DEG, this.azimuth, true, this.flapRate), available = windPower(w);
    const g = this.electrical.sample, out = g.connected ? transformer(g.gridPower, g.reactive, TRANSFORMER) : { losses: 0, active: 0, reactive: 0 }, moving = w.speed > 0.5;
    const shaftTorque = STIFFNESS * this.twist + DAMPING * (this.omega - this.omegaGen);
    const beam = bendBlade(loadAlong(l.blades[0].sections!, this.flapAcceleration[0]), this.omega, this.pitches[0]);
    return {
      time: this.time, wind: w.speed, omega: this.omega, azimuth: this.azimuth, pitch,
      generatorSpeed: speed, torque: l.torque, shaftTorque, twist: this.twist,
      thrust: l.thrust, generatorTorque: g.connected && speed > 0 ? g.mechanical / speed : 0, bending: beam.moment[0],
      windPower: available, rotorPower: l.torque * this.omega, gearboxLoss: gearboxLoss(shaftTorque, this.omegaGen) * this.omegaGen,
      electricPower: g.gridPower, transformerLoss: out.losses, exportPower: out.active, exportReactive: out.reactive, generator: g,
      cp: moving ? (l.torque * this.omega) / available : null, tsr: moving ? (this.omega * NREL.tipRadius) / w.speed : null,
      heading: this.heading, direction: this.direction, yawing: this.yawing, brakeTorque: speed > 0.01 ? this.brake * BRAKE.torque : 0,
      pitches: this.pitches, sway: this.sway, acceleration: this.acceleration, vibration: this.rms,
      flap: this.flap, flapAcceleration: this.flapAcceleration[0],
      tipDeflection: beam.deflection.at(-1)!, bladeStrain: Math.max(...beam.strain.map(Math.abs)), towerStress: towerStress(TOWER_STIFFNESS * this.sway * NREL.towerHeight), oil: this.oil, winding: this.winding,
      measuredYaw: this.vane, production: this.production, alarms: this.monitor.active,
      status: this.status, trip: this.trip,
    };
  }

  /** Ondas de tensión y corriente de los últimos 100 ms. */
  scope(): Scope { return this.electrical.scope(); }

  /** Cálculo sección a sección de las tres palas, para dibujar las fuerzas y el perfil. */
  sections(): Section[][] {
    const w = this.wind(this.time);
    return [0, 1, 2].map((i) => bladeLoads(w, this.omega, this.pitches[i], (this.heading - this.direction) * DEG, this.azimuth + (i * 2 * Math.PI) / 3, true, this.flapRate[i]).sections!);
  }
}
