/**
 * Dinámica del rotor y de la transmisión: dos masas unidas por un eje flexible.
 *   J_r·dω_r/dt = Q_aero − Q_eje        J_g·dω_g/dt = Q_eje − pérdidas − N·Q_gen        Q_eje = K·θ + D·(ω_r − ω_g)
 * con ω_g, la velocidad del generador, referida al eje lento.
 * El control actúa una vez por paso y el movimiento se integra con Runge-Kutta 4 de paso fijo.
 * Módulo puro y reproducible: el mismo estado y las mismas entradas dan siempre el mismo resultado. Unidades SI.
 */
import { BRAKE, CONTROL, DEG, NREL, PROTECTION, STOP_PITCH_RATE, TRANSFORMER, WIND, YAW } from '../model/turbine';
import { bladeLoads, coefficients, rotorLoads, windPower, type Section, type Wind } from './aero';
import { compensated, DAMPING, gearboxLoss, resisting, STIFFNESS } from './drivetrain';
import { Electrical, transformer, type ElectricalState, type Scope } from './electrical';
import { generator } from './generator';
import { controlStep, generatorTorque, integralFor, NREL_TUNING, type ControllerState, type Tuning } from './control';

/** Paso de integración, s. */
export const STEP = 0.02;
const GENERATOR_INERTIA = NREL.generatorInertia;
const ROTOR_INERTIA = NREL.drivetrainInertia - GENERATOR_INERTIA * NREL.gearRatio ** 2;

/** Orden del operador. */
export type Order = 'marcha' | 'paro' | 'emergencia';
export interface Inputs extends Tuning {
  order: Order;
  /** Viento pedido a la altura del buje, m/s. El viento real se acerca a él a 1 m/s cada segundo. */
  wind: number; shear: number; density: number;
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
}
export const DEFAULTS: Inputs = { wind: 8, shear: 0.2, density: 1.225, direction: 0, autoYaw: true, yaw: 0, order: 'marcha', ...NREL_TUNING, autoPitch: true, pitch: 0, reactive: 0, gearRatio: NREL.gearRatio, rotorInertia: 1, resistance: 1 };

export type Trip = 'sobrevelocidad' | 'viento' | 'orientacion' | 'emergencia';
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

/** Punto estacionario del control automático para unas condiciones, resuelto directamente (sin integrar en el tiempo). */
export function steadyState(inputs: Inputs): { omega: number; pitch: number } {
  const wind = toWind(inputs), yaw = misalignment(inputs), N = inputs.gearRatio, rated = CONTROL.ratedSpeed / N;
  const manual = inputs.autoPitch ? 0 : inputs.pitch * DEG;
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
  let lo = 0, hi = 0;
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

type State = [rotor: number, generator: number, twist: number, azimuth: number];

export class Simulation {
  inputs: Inputs;
  /** `omega`: rotor. `omegaGen`: generador, referido al eje lento. */
  time = 0; omega = 0; omegaGen = 0; twist = 0; azimuth = 0; trip: Trip | null = null;
  /** Orientación de la góndola, dirección real del viento (°) y sentido de giro de los motores. */
  heading = 0; direction = 0; yawing = 0;
  /** Freno mecánico, de 0 (suelto) a 1 (aplicado). */
  brake = 0;
  controller: ControllerState = { filteredSpeed: 0, integral: 0, torque: 0, pitch: 0 };
  /** Energía acumulada desde el inicio, J. `stored` es la variación de energía de giro y de torsión del eje. */
  energy: Energy = { aero: 0, generator: 0, gearbox: 0, damping: 0, brake: 0, stored: 0 };
  private electrical: Electrical; private wantsGrid = false;
  private gustStart = -Infinity; private windAverage: number; private meanWind: number; private stored0: number; private yawError = 0;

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
  }

  private get rotorInertia() { return ROTOR_INERTIA * this.inputs.rotorInertia; }
  private get generatorInertia() { return GENERATOR_INERTIA * this.inputs.gearRatio ** 2; }
  private get stored() { return 0.5 * (this.rotorInertia * this.omega ** 2 + this.generatorInertia * this.omegaGen ** 2 + STIFFNESS * this.twist ** 2); }
  /** Velocidad del eje rápido, rad/s. Es la que mide el control. */
  get generatorSpeed() { return this.omegaGen * this.inputs.gearRatio; }

  set(patch: Partial<Inputs>) {
    const before = this.inputs; this.inputs = { ...before, ...patch };
    // Al cambiar Ki el integrador se reajusta para que las palas no salten.
    if (this.inputs.ki !== before.ki) this.controller = { ...this.controller, integral: integralFor(this.controller.pitch, this.inputs.ki) };
  }
  gust() { if (this.time - this.gustStart > GUST_TIME) this.gustStart = this.time; }
  /** Tras una protección solo se puede rearmar con el rotor lento, el viento por debajo del de parada y la góndola orientada. */
  get canRearm() {
    return !!this.trip && this.windAverage < WIND.cutOut && this.generatorSpeed < CONTROL.cutInSpeed && Math.abs(this.yawError) < PROTECTION.misalignment
      && (this.trip !== 'emergencia' || this.generatorSpeed < 0.05 * CONTROL.ratedSpeed);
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
    const error = this.heading - this.direction;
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
  windAt(t: number) { return gustSpeed(this.meanAt(t), t - this.gustStart); }
  private wind(t: number) { return toWind(this.inputs, this.windAt(t)); }

  step(dt = STEP) {
    this.orient(dt);
    const yaw = (this.heading - this.direction) * DEG;
    this.windAverage += (this.windAt(this.time) - this.windAverage) * (1 - Math.exp(-dt / PROTECTION.windAverage));
    if (!this.trip) {
      if (this.inputs.order === 'emergencia') this.trip = 'emergencia';
      else if (this.generatorSpeed > PROTECTION.overspeed * CONTROL.ratedSpeed) this.trip = 'sobrevelocidad';
      else if (this.windAverage > WIND.cutOut) this.trip = 'viento';
      else if (Math.abs(this.yawError) > PROTECTION.misalignment) this.trip = 'orientacion';
    }
    // El freno solo actúa en emergencia y queda puesto hasta rearmar.
    this.brake = this.trip === 'emergencia' ? Math.min(1, this.brake + dt / BRAKE.time) : 0;
    const stopping = this.inputs.order !== 'marcha';
    const mode = this.trip ? { auto: false as const, target: CONTROL.maxPitch }
      : stopping ? { auto: false as const, target: CONTROL.maxPitch, rate: STOP_PITCH_RATE }
      : this.inputs.autoPitch ? { auto: true as const } : { auto: false as const, target: this.inputs.pitch * DEG };
    this.controller = controlStep(this.controller, this.generatorSpeed, mode, !this.trip && this.electrical.breaker === 'cerrado', dt, this.inputs);
    // Conecta al alcanzar la velocidad mínima y desconecta algo por debajo, para no entrar y salir sin parar.
    this.wantsGrid = !this.trip && !(stopping && !this.wantsGrid) && this.controller.filteredSpeed > CONTROL.cutInSpeed * (this.wantsGrid ? 0.97 : 1);

    const { pitch } = this.controller, t = this.time;
    const demand = { torque: compensated(this.controller.torque, this.inputs.gearRatio), reactive: this.inputs.reactive * 1e6, enable: this.wantsGrid };
    const Qg = this.electrical.step(dt, this.generatorSpeed, demand) * this.inputs.gearRatio;
    const Jr = this.rotorInertia, Jg = this.generatorInertia, e = this.energy, held = this.brake * BRAKE.torque * this.inputs.gearRatio;
    // Derivadas del estado y potencias instantáneas de cada término del balance de energía.
    const rates = ([wr, wg, twist, azimuth]: State, time: number) => {
      const aero = rotorLoads(this.wind(time), Math.max(0, wr), pitch, yaw, azimuth).torque;
      const shaft = STIFFNESS * twist + DAMPING * (wr - wg), loss = gearboxLoss(shaft, wg);
      // El freno, como todo rozamiento, solo se opone: con el eje parado iguala al par que llega, hasta su máximo.
      const brake = wg > 1e-4 ? held : Math.min(held, Math.max(0, shaft - loss - Qg));
      let accel = (shaft - loss - brake - Qg) / Jg;
      if (wg <= 0 && accel < 0) accel = 0; // parada, la transmisión no gira hacia atrás
      return { d: [(aero - shaft) / Jr, accel, wr - wg, wr] as State, p: [aero * wr, Qg * wg, loss * wg, DAMPING * (wr - wg) ** 2, brake * wg] };
    };
    const x: State = [this.omega, this.omegaGen, this.twist, this.azimuth];
    const at = (k: State, h: number) => x.map((v, i) => v + h * k[i]) as State;
    const k1 = rates(x, t), k2 = rates(at(k1.d, dt / 2), t + dt / 2), k3 = rates(at(k2.d, dt / 2), t + dt / 2), k4 = rates(at(k3.d, dt), t + dt);
    const sum = (a: number, b: number, c: number, d: number) => (dt / 6) * (a + 2 * b + 2 * c + d);
    const y = x.map((v, i) => v + sum(k1.d[i], k2.d[i], k3.d[i], k4.d[i])) as State;
    [this.omega, this.omegaGen, this.twist, this.azimuth] = y;
    this.omegaGen = Math.max(0, this.omegaGen);
    const [aero, gen, gear, damp, brake] = k1.p.map((_, i) => sum(k1.p[i], k2.p[i], k3.p[i], k4.p[i]));
    e.aero += aero; e.generator += gen; e.gearbox += gear; e.damping += damp; e.brake += brake; e.stored = this.stored - this.stored0;
    this.meanWind = this.meanAt(t + dt);
    this.time = t + dt;
  }

  run(seconds: number, dt = STEP) { for (let i = Math.round(seconds / dt); i > 0; i--) this.step(dt); }

  sample(): Sample {
    const w = this.wind(this.time), { pitch } = this.controller, speed = this.generatorSpeed;
    const l = rotorLoads(w, Math.max(0, this.omega), pitch, (this.heading - this.direction) * DEG, this.azimuth), available = windPower(w);
    const g = this.electrical.sample, out = g.connected ? transformer(g.gridPower, g.reactive, TRANSFORMER) : { losses: 0, active: 0, reactive: 0 }, moving = w.speed > 0.5;
    const shaftTorque = STIFFNESS * this.twist + DAMPING * (this.omega - this.omegaGen);
    const status: Status = this.trip ? 'parada' : this.inputs.order !== 'marcha' ? (speed > 0.1 * CONTROL.ratedSpeed ? 'parando' : 'parado') : g.breaker === 'magnetizando' ? 'conectando' : !g.connected ? (w.speed >= WIND.cutIn && this.inputs.autoPitch ? 'arrancando' : 'sin-produccion') : g.gridPower > 0.98 * CONTROL.ratedPower ? 'nominal' : 'parcial';
    return {
      time: this.time, wind: w.speed, omega: this.omega, azimuth: this.azimuth, pitch,
      generatorSpeed: speed, torque: l.torque, shaftTorque, twist: this.twist,
      thrust: l.thrust, generatorTorque: g.connected && speed > 0 ? g.mechanical / speed : 0, bending: l.blades[0].bending,
      windPower: available, rotorPower: l.torque * this.omega, gearboxLoss: gearboxLoss(shaftTorque, this.omegaGen) * this.omegaGen,
      electricPower: g.gridPower, transformerLoss: out.losses, exportPower: out.active, exportReactive: out.reactive, generator: g,
      cp: moving ? (l.torque * this.omega) / available : null, tsr: moving ? (this.omega * NREL.tipRadius) / w.speed : null,
      heading: this.heading, direction: this.direction, yawing: this.yawing, brakeTorque: speed > 0.01 ? this.brake * BRAKE.torque : 0,
      status, trip: this.trip,
    };
  }

  /** Ondas de tensión y corriente de los últimos 100 ms. */
  scope(): Scope { return this.electrical.scope(); }

  /** Cálculo sección a sección de las tres palas, para dibujar las fuerzas y el perfil. */
  sections(): Section[][] {
    const w = this.wind(this.time);
    return [0, 1, 2].map((i) => bladeLoads(w, this.omega, this.controller.pitch, (this.heading - this.direction) * DEG, this.azimuth + (i * 2 * Math.PI) / 3, true).sections!);
  }
}
