/**
 * Control básico de NREL: par del generador según la velocidad y paso de pala con un PI de ganancia programada.
 * Módulo puro. Velocidades en el eje rápido, rad/s; par en N·m; ángulos en rad.
 */
import { CONTROL as C, DEG } from '../model/turbine';

const slope15 = (C.optimalGain * C.region2Speed ** 2) / (C.region2Speed - C.cutInSpeed);
const slipSpeed = C.region3Speed / (1 + C.region25Slip);
const slope25 = C.ratedMechanicalPower / C.region3Speed / (C.region3Speed - slipSpeed);
const transition = (slope25 - Math.sqrt(slope25 * (slope25 - 4 * C.optimalGain * slipSpeed))) / (2 * C.optimalGain);

/** Par que pide el control. `holdPower` mantiene potencia constante mientras las palas estén limitando. */
export function generatorTorque(speed: number, holdPower = false): number {
  let q: number;
  if (speed >= C.region3Speed || (holdPower && speed > C.cutInSpeed)) q = C.ratedMechanicalPower / speed;
  else if (speed <= C.cutInSpeed) q = 0;
  else if (speed < C.region2Speed) q = slope15 * (speed - C.cutInSpeed);
  else if (speed < transition) q = C.optimalGain * speed * speed; // par óptimo: mantiene la TSR de máximo Cp
  else q = slope25 * (speed - slipSpeed);
  return Math.min(q, C.maxTorque);
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const pitchGain = (pitch: number) => 1 / (1 + pitch / C.pitchGainAngle);

export interface ControllerState { filteredSpeed: number; integral: number; torque: number; pitch: number }
export type PitchMode = { auto: true } | { auto: false; target: number };

/** Deja el integrador en el valor que mantiene el paso actual: evita saltos al pasar a automático. */
export const integralFor = (pitch: number) => pitch / (pitchGain(pitch) * C.pitchKi);

/** Un ciclo de control. El accionamiento de paso se modela ideal, con velocidad máxima. */
export function controlStep(s: ControllerState, speed: number, mode: PitchMode, connected: boolean, dt: number): ControllerState {
  const alpha = Math.exp(-dt * C.filterCorner);
  const filteredSpeed = (1 - alpha) * speed + alpha * s.filteredSpeed;

  const wanted = connected ? generatorTorque(filteredSpeed, mode.auto && s.pitch >= DEG) : 0;
  const torque = connected ? s.torque + clamp(wanted - s.torque, -C.maxTorqueRate * dt, C.maxTorqueRate * dt) : 0;

  let integral = s.integral, order: number;
  if (mode.auto) {
    const gain = pitchGain(s.pitch), error = filteredSpeed - C.ratedSpeed;
    integral = clamp(integral + error * dt, 0, C.maxPitch / (gain * C.pitchKi)); // sin acumulación en los topes
    order = gain * (C.pitchKp * error + C.pitchKi * integral);
  } else {
    order = mode.target;
    integral = integralFor(s.pitch);
  }
  order = clamp(order, 0, C.maxPitch);
  const pitch = s.pitch + clamp(order - s.pitch, -C.maxPitchRate * dt, C.maxPitchRate * dt);
  return { filteredSpeed, integral, torque, pitch };
}
