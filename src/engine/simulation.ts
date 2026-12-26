/**
 * Dinámica del rotor con tren de potencia rígido: J·dω/dt = Q_aero − N·Q_gen.
 * El control actúa una vez por paso y el movimiento se integra con Runge-Kutta 4 de paso fijo.
 * Módulo puro y reproducible: el mismo estado y las mismas entradas dan siempre el mismo resultado. Unidades SI.
 */
import { CONTROL, DEG, NREL, PROTECTION, WIND } from '../model/turbine';
import { bladeLoads, coefficients, rotorLoads, windPower, type Section, type Wind } from './aero';
import { controlStep, generatorTorque, integralFor, type ControllerState } from './control';

/** Paso de integración, s. */
export const STEP = 0.02;
const N = NREL.gearRatio, J = NREL.drivetrainInertia, ETA = NREL.generatorEfficiency;

export interface Inputs {
  /** Viento pedido a la altura del buje, m/s. El viento real se acerca a él a 1 m/s cada segundo. */
  wind: number; shear: number; density: number;
  /** Desalineación de la góndola con el viento, °. */
  yaw: number;
  autoPitch: boolean;
  /** Paso pedido a mano, °. Solo actúa con autoPitch = false. */
  pitch: number;
}
export const DEFAULTS: Inputs = { wind: 8, shear: 0.2, density: 1.225, yaw: 0, autoPitch: true, pitch: 0 };

export type Trip = 'sobrevelocidad' | 'viento';
export type Status = 'sin-produccion' | 'parcial' | 'nominal' | 'parada';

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
  torque: number; thrust: number; generatorTorque: number; bending: number;
  windPower: number; rotorPower: number; electricPower: number;
  /** null cuando no hay viento con el que comparar. */
  cp: number | null; tsr: number | null;
  status: Status; trip: Trip | null;
}
export interface Energy { aero: number; generator: number; kinetic: number }

const toWind = (i: Inputs, speed = i.wind): Wind => ({ speed: Math.max(0, speed), shear: i.shear, density: i.density });

/** Punto estacionario del control automático para unas condiciones, resuelto directamente (sin integrar en el tiempo). */
export function steadyState(inputs: Inputs): { omega: number; pitch: number } {
  const wind = toWind(inputs), yaw = inputs.yaw * DEG, rated = CONTROL.ratedSpeed / N;
  const manual = inputs.autoPitch ? 0 : inputs.pitch * DEG;
  if (wind.speed < 0.5) return { omega: 0, pitch: manual };
  const excess = (omega: number, pitch: number) => coefficients(wind, omega, pitch, yaw).torque - N * generatorTorque(omega * N);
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
  const electric = ETA * N * generatorTorque(s.omega * N) * s.omega;
  return { wind: inputs.wind, ...s, electric, thrust: c.thrust, cp: c.cp, available: windPower(toWind(inputs)) };
}

export class Simulation {
  inputs: Inputs;
  time = 0; omega = 0; azimuth = 0; trip: Trip | null = null;
  controller: ControllerState = { filteredSpeed: 0, integral: 0, torque: 0, pitch: 0 };
  /** Energía acumulada desde el inicio, J. `kinetic` es la variación de energía de giro. */
  energy: Energy = { aero: 0, generator: 0, kinetic: 0 };
  private gustStart = -Infinity; private windAverage: number; private meanWind: number; private omega0: number;

  constructor(inputs: Partial<Inputs> = {}) {
    this.inputs = { ...DEFAULTS, ...inputs };
    const s = steadyState(this.inputs);
    this.omega = this.omega0 = s.omega;
    this.meanWind = this.inputs.wind;
    this.windAverage = Math.min(this.inputs.wind, WIND.cutOut);
    const speed = s.omega * N;
    this.controller = { filteredSpeed: speed, integral: integralFor(s.pitch), torque: generatorTorque(speed), pitch: s.pitch };
  }

  set(patch: Partial<Inputs>) { this.inputs = { ...this.inputs, ...patch }; }
  gust() { if (this.time - this.gustStart > GUST_TIME) this.gustStart = this.time; }
  /** Tras una parada solo se puede rearmar con el viento medio por debajo del de parada y el rotor lento. */
  get canRearm() { return !!this.trip && this.windAverage < WIND.cutOut && this.omega * N < CONTROL.cutInSpeed; }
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
      if (this.omega * N > PROTECTION.overspeed * CONTROL.ratedSpeed) this.trip = 'sobrevelocidad';
      else if (this.windAverage > WIND.cutOut) this.trip = 'viento';
    }
    const mode = this.trip ? { auto: false as const, target: CONTROL.maxPitch }
      : this.inputs.autoPitch ? { auto: true as const } : { auto: false as const, target: this.inputs.pitch * DEG };
    this.controller = controlStep(this.controller, this.omega * N, mode, !this.trip, dt);

    const { pitch } = this.controller, Qg = this.controller.torque * N, { omega: w, azimuth: a, time: t } = this;
    const aero = (omega: number, azimuth: number, time: number) => rotorLoads(this.wind(time), Math.max(0, omega), pitch, yaw, azimuth).torque;
    // Un generador no puede arrancar el rotor hacia atrás: parado, el par neto negativo no lo mueve.
    const accel = (omega: number, q: number) => (omega <= 0 && q < Qg ? 0 : (q - Qg) / J);
    const q1 = aero(w, a, t), k1 = accel(w, q1);
    const w2 = w + (dt / 2) * k1, q2 = aero(w2, a + (dt / 2) * w, t + dt / 2), k2 = accel(w2, q2);
    const w3 = w + (dt / 2) * k2, q3 = aero(w3, a + (dt / 2) * w2, t + dt / 2), k3 = accel(w3, q3);
    const w4 = w + dt * k3, q4 = aero(w4, a + dt * w3, t + dt), k4 = accel(w4, q4);
    this.omega = Math.max(0, w + (dt / 6) * (k1 + 2 * k2 + 2 * k3 + k4));
    this.azimuth = a + (dt / 6) * (w + 2 * w2 + 2 * w3 + w4);
    this.energy.aero += (dt / 6) * (q1 * w + 2 * q2 * w2 + 2 * q3 * w3 + q4 * w4);
    this.energy.generator += Qg * (this.azimuth - a);
    this.energy.kinetic = 0.5 * J * (this.omega ** 2 - this.omega0 ** 2);
    this.meanWind = this.meanAt(t + dt);
    this.time = t + dt;
  }

  run(seconds: number, dt = STEP) { for (let i = Math.round(seconds / dt); i > 0; i--) this.step(dt); }

  sample(): Sample {
    const w = this.wind(this.time), { pitch, torque } = this.controller;
    const l = rotorLoads(w, this.omega, pitch, this.inputs.yaw * DEG, this.azimuth), available = windPower(w);
    const mechanical = torque * N * this.omega, moving = w.speed > 0.5;
    const status: Status = this.trip ? 'parada' : mechanical <= 1e3 ? 'sin-produccion' : mechanical > 0.98 * CONTROL.ratedMechanicalPower ? 'nominal' : 'parcial';
    return {
      time: this.time, wind: w.speed, omega: this.omega, azimuth: this.azimuth, pitch,
      torque: l.torque, thrust: l.thrust, generatorTorque: torque, bending: l.blades[0].bending,
      windPower: available, rotorPower: l.torque * this.omega, electricPower: ETA * mechanical,
      cp: moving ? (l.torque * this.omega) / available : null, tsr: moving ? (this.omega * NREL.tipRadius) / w.speed : null,
      status, trip: this.trip,
    };
  }

  /** Cálculo sección a sección de las tres palas, para dibujar las fuerzas y el perfil. */
  sections(): Section[][] {
    const w = this.wind(this.time);
    return [0, 1, 2].map((i) => bladeLoads(w, this.omega, this.controller.pitch, this.inputs.yaw * DEG, this.azimuth + (i * 2 * Math.PI) / 3, true).sections!);
  }
}
