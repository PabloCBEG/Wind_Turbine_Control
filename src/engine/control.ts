/**
 * Control de NREL: par del generador según la velocidad y paso de pala con un PI de ganancia programada.
 * Se le pueden cambiar las ganancias y añadir un término derivado, que NREL no usa.
 * Módulo puro. Velocidades en el eje rápido, rad/s; par en N·m; ángulos en rad.
 */
import { CONTROL as C, DEG } from '../model/turbine';

const slipSpeed = C.region3Speed / (1 + C.region25Slip);
const slope25 = C.ratedMechanicalPower / C.region3Speed / (C.region3Speed - slipSpeed);
/** Ajuste del control. `kp`, `ki` y `torqueGain` multiplican los valores de NREL; `kd`, en s². */
export interface Tuning { kp: number; ki: number; kd: number; torqueGain: number }
export const NREL_TUNING: Tuning = { kp: 1, ki: 1, kd: 0, torqueGain: 1 };

/** Par que pide el control. `holdPower` mantiene potencia constante mientras las palas estén limitando. */
export function generatorTorque(speed: number, holdPower = false, gain = 1): number {
  const k = C.optimalGain * gain, slope15 = (k * C.region2Speed ** 2) / (C.region2Speed - C.cutInSpeed);
  const transition = (slope25 - Math.sqrt(slope25 * (slope25 - 4 * k * slipSpeed))) / (2 * k);
  let q: number;
  if (speed >= C.region3Speed || (holdPower && speed > C.cutInSpeed)) q = C.ratedMechanicalPower / speed;
  else if (speed <= C.cutInSpeed) q = 0;
  else if (speed < C.region2Speed) q = slope15 * (speed - C.cutInSpeed);
  else if (speed < transition) q = k * speed * speed; // par óptimo: mantiene la TSR de máximo Cp
  else q = slope25 * (speed - slipSpeed);
  return Math.min(q, C.maxTorque);
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const pitchGain = (pitch: number) => 1 / (1 + pitch / C.pitchGainAngle);

export interface ControllerState { filteredSpeed: number; integral: number; torque: number; pitch: number }
export type PitchMode = { auto: true } | { auto: false; target: number; rate?: number };

/** Deja el integrador en el valor que mantiene el paso actual: evita saltos al pasar a automático. */
export const integralFor = (pitch: number, ki = 1) => (ki > 0 ? pitch / (pitchGain(pitch) * C.pitchKi * ki) : 0);

/**
 * Un ciclo de control. `minPitch`: paso mínimo en automático, mayor que cero si se recorta el empuje.
 * El accionamiento de paso se modela ideal, con velocidad máxima.
 */
export function controlStep(s: ControllerState, speed: number, mode: PitchMode, connected: boolean, dt: number, t: Tuning = NREL_TUNING, minPitch = 0): ControllerState {
  const alpha = Math.exp(-dt * C.filterCorner);
  const filteredSpeed = (1 - alpha) * speed + alpha * s.filteredSpeed;

  const wanted = connected ? generatorTorque(filteredSpeed, mode.auto && s.pitch >= minPitch + DEG, t.torqueGain) : 0;
  const torque = connected ? s.torque + clamp(wanted - s.torque, -C.maxTorqueRate * dt, C.maxTorqueRate * dt) : 0;

  const Kp = C.pitchKp * t.kp, Ki = C.pitchKi * t.ki;
  let integral = s.integral, order: number, rate = C.maxPitchRate as number;
  if (mode.auto) {
    const gain = pitchGain(s.pitch), error = filteredSpeed - C.ratedSpeed;
    integral = Ki > 0 ? clamp(integral + error * dt, minPitch / (gain * Ki), C.maxPitch / (gain * Ki)) : 0; // sin acumulación en los topes
    order = gain * (Kp * error + Ki * integral + (t.kd * (filteredSpeed - s.filteredSpeed)) / dt);
  } else {
    order = mode.target;
    integral = integralFor(s.pitch, t.ki);
    rate = mode.rate ?? rate;
  }
  order = clamp(order, mode.auto ? minPitch : 0, C.maxPitch);
  const pitch = s.pitch + clamp(order - s.pitch, -rate * dt, rate * dt);
  return { filteredSpeed, integral, torque, pitch };
}
