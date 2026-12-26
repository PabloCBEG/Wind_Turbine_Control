/**
 * Dinámica del rotor y de la transmisión: dos masas unidas por un eje flexible.
 *   J_r·dω_r/dt = Q_aero − Q_eje        J_g·dω_g/dt = Q_eje − pérdidas − N·Q_gen        Q_eje = K·θ + D·(ω_r − ω_g)
 * con ω_g, la velocidad del generador, referida al eje lento.
 * El control actúa una vez por paso y el movimiento se integra con Runge-Kutta 4 de paso fijo.
 * Módulo puro y reproducible: el mismo estado y las mismas entradas dan siempre el mismo resultado. Unidades SI.
 */
import { CONTROL, DEG, NREL, PROTECTION, TRANSFORMER, WIND } from '../model/turbine';
import { bladeLoads, coefficients, rotorLoads, windPower, type Section, type Wind } from './aero';
import { compensated, DAMPING, gearboxLoss, resisting, STIFFNESS } from './drivetrain';
import { Electrical, transformer, type ElectricalState, type Scope } from './electrical';
import { generator } from './generator';
import { controlStep, generatorTorque, integralFor, type ControllerState } from './control';

/** Paso de integración, s. */
export const STEP = 0.02;
const GENERATOR_INERTIA = NREL.generatorInertia;
const ROTOR_INERTIA = NREL.drivetrainInertia - GENERATOR_INERTIA * NREL.gearRatio ** 2;

export interface Inputs {
  /** Viento pedido a la altura del buje, m/s. El viento real se acerca a él a 1 m/s cada segundo. */
  wind: number; shear: number; density: number;
  /** Desalineación de la góndola con el viento, °. */
  yaw: number;
  autoPitch: boolean;
  /** Paso pedido a mano, °. Solo actúa con autoPitch = false. */
  pitch: number;
  /** Potencia reactiva pedida en bornes, Mvar. Positiva si se entrega a la red. */
  reactive: number;
  /** Cambios de diseño, solo para ensayos: relación de la multiplicadora y factores de inercia del rotor y de resistencia. */
  gearRatio: number; rotorInertia: number; resistance: number;
}
export const DEFAULTS: Inputs = { wind: 8, shear: 0.2, density: 1.225, yaw: 0, autoPitch: true, pitch: 0, reactive: 0, gearRatio: NREL.gearRatio, rotorInertia: 1, resistance: 1 };

export type Trip = 'sobrevelocidad' | 'viento';
export type Status = 'sin-produccion' | 'conectando' | 'parcial' | 'nominal' | 'parada';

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
  /** null cuando no hay viento con el que comparar. */
  cp: number | null; tsr: number | null;
  status: Status; trip: Trip | null;
}
export interface Energy { aero: number; generator: number; gearbox: number; damping: number; stored: number }

const toWind = (i: Inputs, speed = i.wind): Wind => ({ speed: Math.max(0, speed), shear: i.shear, density: i.density });

/** Punto estacionario del control automático para unas condiciones, resuelto directamente (sin integrar en el tiempo). */
export function steadyState(inputs: Inputs): { omega: number; pitch: number } {
  const wind = toWind(inputs), yaw = inputs.yaw * DEG, N = inputs.gearRatio, rated = CONTROL.ratedSpeed / N;
  const manual = inputs.autoPitch ? 0 : inputs.pitch * DEG;
  if (wind.speed < 0.5) return { omega: 0, pitch: manual };
  const excess = (omega: number, pitch: number) => coefficients(wind, omega, pitch, yaw).torque - resisting(generatorTorque(omega * N), N);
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
  const c = s.omega > 0 ? coefficients(toWind(inputs), s.omega, s.pitch, inputs.yaw * DEG) : { power: 0, thrust: 0, cp: 0 };
  const N = inputs.gearRatio, g = generator(compensated(generatorTorque(s.omega * N), N), s.omega * N, inputs.resistance, inputs.reactive * 1e6);
  return { wind: inputs.wind, ...s, electric: g.gridPower, slip: g.slip, thrust: c.thrust, cp: c.cp, available: windPower(toWind(inputs)) };
}

type State = [rotor: number, generator: number, twist: number, azimuth: number];

export class Simulation {
  inputs: Inputs;
  /** `omega`: rotor. `omegaGen`: generador, referido al eje lento. */
  time = 0; omega = 0; omegaGen = 0; twist = 0; azimuth = 0; trip: Trip | null = null;
  controller: ControllerState = { filteredSpeed: 0, integral: 0, torque: 0, pitch: 0 };
  /** Energía acumulada desde el inicio, J. `stored` es la variación de energía de giro y de torsión del eje. */
  energy: Energy = { aero: 0, generator: 0, gearbox: 0, damping: 0, stored: 0 };
  private electrical: Electrical; private wantsGrid = false;
  private gustStart = -Infinity; private windAverage: number; private meanWind: number; private stored0: number;

  constructor(inputs: Partial<Inputs> = {}) {
    this.inputs = { ...DEFAULTS, ...inputs };
    const s = steadyState(this.inputs), speed = s.omega * this.inputs.gearRatio, law = generatorTorque(speed);
    this.omega = this.omegaGen = s.omega;
    this.twist = s.omega > 0 ? resisting(law, this.inputs.gearRatio) / STIFFNESS : 0;
    this.stored0 = this.stored;
    this.meanWind = this.inputs.wind;
    this.windAverage = Math.min(this.inputs.wind, WIND.cutOut);
    this.controller = { filteredSpeed: speed, integral: integralFor(s.pitch), torque: law, pitch: s.pitch };
    this.electrical = new Electrical(this.inputs.resistance);
    const torque = compensated(law, this.inputs.gearRatio);
    if (torque > 0) { this.wantsGrid = true; this.electrical.settle(torque, speed, this.inputs.reactive * 1e6); }
  }

  private get rotorInertia() { return ROTOR_INERTIA * this.inputs.rotorInertia; }
  private get generatorInertia() { return GENERATOR_INERTIA * this.inputs.gearRatio ** 2; }
  private get stored() { return 0.5 * (this.rotorInertia * this.omega ** 2 + this.generatorInertia * this.omegaGen ** 2 + STIFFNESS * this.twist ** 2); }
  /** Velocidad del eje rápido, rad/s. Es la que mide el control. */
  get generatorSpeed() { return this.omegaGen * this.inputs.gearRatio; }

  set(patch: Partial<Inputs>) { this.inputs = { ...this.inputs, ...patch }; }
  gust() { if (this.time - this.gustStart > GUST_TIME) this.gustStart = this.time; }
  /** Tras una parada solo se puede rearmar con el viento medio por debajo del de parada y el rotor lento. */
  get canRearm() { return !!this.trip && this.windAverage < WIND.cutOut && this.generatorSpeed < CONTROL.cutInSpeed; }
  rearm() { if (!this.canRearm) return; this.trip = null; this.controller.integral = integralFor(this.controller.pitch); }

  private meanAt(t: number) {
    const reach = WIND.rate * (t - this.time), gap = this.inputs.wind - this.meanWind;
    return this.meanWind + Math.min(reach, Math.max(-reach, gap));
  }
  /** Viento a la altura del buje en un instante del paso actual. */
  windAt(t: number) { return gustSpeed(this.meanAt(t), t - this.gustStart); }
  private wind(t: number) { return toWind(this.inputs, this.windAt(t)); }

  step(dt = STEP) {
    const yaw = this.inputs.yaw * DEG;
    this.windAverage += (this.windAt(this.time) - this.windAverage) * (1 - Math.exp(-dt / PROTECTION.windAverage));
    if (!this.trip) {
      if (this.generatorSpeed > PROTECTION.overspeed * CONTROL.ratedSpeed) this.trip = 'sobrevelocidad';
      else if (this.windAverage > WIND.cutOut) this.trip = 'viento';
    }
    const mode = this.trip ? { auto: false as const, target: CONTROL.maxPitch }
      : this.inputs.autoPitch ? { auto: true as const } : { auto: false as const, target: this.inputs.pitch * DEG };
    this.controller = controlStep(this.controller, this.generatorSpeed, mode, !this.trip && this.electrical.breaker === 'cerrado', dt);
    // Conecta al alcanzar la velocidad mínima y desconecta algo por debajo, para no entrar y salir sin parar.
    this.wantsGrid = !this.trip && this.controller.filteredSpeed > CONTROL.cutInSpeed * (this.wantsGrid ? 0.97 : 1);

    const { pitch } = this.controller, t = this.time;
    const demand = { torque: compensated(this.controller.torque, this.inputs.gearRatio), reactive: this.inputs.reactive * 1e6, enable: this.wantsGrid };
    const Qg = this.electrical.step(dt, this.generatorSpeed, demand) * this.inputs.gearRatio;
    const Jr = this.rotorInertia, Jg = this.generatorInertia, e = this.energy;
    // Derivadas del estado y potencias instantáneas de cada término del balance de energía.
    const rates = ([wr, wg, twist, azimuth]: State, time: number) => {
      const aero = rotorLoads(this.wind(time), Math.max(0, wr), pitch, yaw, azimuth).torque;
      const shaft = STIFFNESS * twist + DAMPING * (wr - wg), loss = gearboxLoss(shaft, wg);
      let accel = (shaft - loss - Qg) / Jg;
      if (wg <= 0 && accel < 0) accel = 0; // parada, la transmisión no gira hacia atrás
      return { d: [(aero - shaft) / Jr, accel, wr - wg, wr] as State, p: [aero * wr, Qg * wg, loss * wg, DAMPING * (wr - wg) ** 2] };
    };
    const x: State = [this.omega, this.omegaGen, this.twist, this.azimuth];
    const at = (k: State, h: number) => x.map((v, i) => v + h * k[i]) as State;
    const k1 = rates(x, t), k2 = rates(at(k1.d, dt / 2), t + dt / 2), k3 = rates(at(k2.d, dt / 2), t + dt / 2), k4 = rates(at(k3.d, dt), t + dt);
    const sum = (a: number, b: number, c: number, d: number) => (dt / 6) * (a + 2 * b + 2 * c + d);
    const y = x.map((v, i) => v + sum(k1.d[i], k2.d[i], k3.d[i], k4.d[i])) as State;
    [this.omega, this.omegaGen, this.twist, this.azimuth] = y;
    this.omegaGen = Math.max(0, this.omegaGen);
    const [aero, gen, gear, damp] = k1.p.map((_, i) => sum(k1.p[i], k2.p[i], k3.p[i], k4.p[i]));
    e.aero += aero; e.generator += gen; e.gearbox += gear; e.damping += damp; e.stored = this.stored - this.stored0;
    this.meanWind = this.meanAt(t + dt);
    this.time = t + dt;
  }

  run(seconds: number, dt = STEP) { for (let i = Math.round(seconds / dt); i > 0; i--) this.step(dt); }

  sample(): Sample {
    const w = this.wind(this.time), { pitch } = this.controller, speed = this.generatorSpeed;
    const l = rotorLoads(w, Math.max(0, this.omega), pitch, this.inputs.yaw * DEG, this.azimuth), available = windPower(w);
    const g = this.electrical.sample, out = g.connected ? transformer(g.gridPower, g.reactive, TRANSFORMER) : { losses: 0, active: 0, reactive: 0 }, moving = w.speed > 0.5;
    const shaftTorque = STIFFNESS * this.twist + DAMPING * (this.omega - this.omegaGen);
    const status: Status = this.trip ? 'parada' : g.breaker === 'magnetizando' ? 'conectando' : !g.connected ? 'sin-produccion' : g.gridPower > 0.98 * CONTROL.ratedPower ? 'nominal' : 'parcial';
    return {
      time: this.time, wind: w.speed, omega: this.omega, azimuth: this.azimuth, pitch,
      generatorSpeed: speed, torque: l.torque, shaftTorque, twist: this.twist,
      thrust: l.thrust, generatorTorque: g.connected && speed > 0 ? g.mechanical / speed : 0, bending: l.blades[0].bending,
      windPower: available, rotorPower: l.torque * this.omega, gearboxLoss: gearboxLoss(shaftTorque, this.omegaGen) * this.omegaGen,
      electricPower: g.gridPower, transformerLoss: out.losses, exportPower: out.active, exportReactive: out.reactive, generator: g,
      cp: moving ? (l.torque * this.omega) / available : null, tsr: moving ? (this.omega * NREL.tipRadius) / w.speed : null,
      status, trip: this.trip,
    };
  }

  /** Ondas de tensión y corriente de los últimos 100 ms. */
  scope(): Scope { return this.electrical.scope(); }

  /** Cálculo sección a sección de las tres palas, para dibujar las fuerzas y el perfil. */
  sections(): Section[][] {
    const w = this.wind(this.time);
    return [0, 1, 2].map((i) => bladeLoads(w, this.omega, this.controller.pitch, this.inputs.yaw * DEG, this.azimuth + (i * 2 * Math.PI) / 3, true).sections!);
  }
}
