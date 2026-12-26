/**
 * Transmisión de dos masas: el rotor y el generador, unidos por un eje que se retuerce y una multiplicadora con pérdidas.
 * Todo referido al eje lento. Módulo puro, en SI.
 */
import { GEARBOX_LOSS, NREL, RPM } from '../model/turbine';

const RATED_LOW = 5e6 / (NREL.ratedRotorSpeed * RPM);
/** Par de rozamiento de la multiplicadora, N·m en el eje lento. */
export const FRICTION = GEARBOX_LOSS.friction * RATED_LOW;
export const STIFFNESS = NREL.torsionStiffness, DAMPING = NREL.torsionDamping;

/** Par perdido en la multiplicadora. Parada, el rozamiento solo se opone hasta donde haga falta. */
export function gearboxLoss(shaft: number, speed: number): number {
  const mesh = GEARBOX_LOSS.mesh * Math.abs(shaft);
  if (speed > 1e-4) return mesh + FRICTION;
  return Math.min(Math.abs(shaft), mesh + FRICTION) * Math.sign(shaft);
}

/**
 * Par del generador para que el rotor vea el par `law` que pide el control. NREL define su ley para una multiplicadora
 * ideal; aquí el control descuenta las pérdidas conocidas. `law` y el resultado, en el eje rápido.
 */
export const compensated = (law: number, ratio: number) => Math.max(0, law * (1 - GEARBOX_LOSS.mesh) - FRICTION / ratio);
/** Par que opone toda la transmisión al rotor en régimen permanente, N·m en el eje lento. */
export const resisting = (law: number, ratio: number) => (compensated(law, ratio) * ratio + FRICTION) / (1 - GEARBOX_LOSS.mesh);
