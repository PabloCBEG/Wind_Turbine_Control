/**
 * Generador de inducción doblemente alimentado (DFIG) en régimen senoidal, con el estátor unido a una red rígida.
 * Se resuelve el circuito equivalente por fase para el par y la velocidad de cada instante. Los transitorios
 * electromagnéticos duran milisegundos y no se representan. Módulo puro; entradas y salidas en SI.
 */
import { GENERATOR as G, synchronousRpm, RPM } from '../model/turbine';

export const synchronousSpeed = synchronousRpm * RPM;
const S = G.ratedApparent, baseCurrent = S / (Math.sqrt(3) * G.statorVoltage);
const Xs = G.statorLeakage + G.magnetizing, Xr = G.rotorLeakage + G.magnetizing, Xm = G.magnetizing;
/** Corriente eficaz máxima prevista en el rotor; dimensiona las válvulas. */
const ratedValve = 2 * baseCurrent * G.turnsRatio * 1.2;

export interface GeneratorState {
  connected: boolean;
  /** Deslizamiento: (velocidad del campo − velocidad del rotor) / velocidad del campo. */
  slip: number;
  /** Frecuencia de las corrientes del rotor, Hz. */
  rotorFrequency: number;
  /** Potencias, W. `rotorPower` es positiva si sale del rotor hacia la red. */
  mechanical: number; airGap: number; statorPower: number; rotorPower: number; gridPower: number;
  /** Corrientes de fase, A, y tensiones entre fases, V. Las del rotor, en sus propios devanados. */
  statorCurrent: number; rotorCurrent: number; statorVoltage: number; rotorVoltage: number;
  losses: { windage: number; statorCopper: number; rotorCopper: number; iron: number; converter: number };
}

const none = { windage: 0, statorCopper: 0, rotorCopper: 0, iron: 0, converter: 0 };
const converterLoss = (current: number) => 3 * (G.valveDrop * ((2 * Math.SQRT2) / Math.PI) * current + (G.valveResistance / ratedValve) * current * current);

/**
 * @param torque par en el eje del generador, N·m, positivo al generar
 * @param speed velocidad del eje, rad/s
 * @param resistance multiplica las resistencias de los devanados (para ensayos)
 */
export function generator(torque: number, speed: number, resistance = 1): GeneratorState {
  const slip = 1 - speed / synchronousSpeed, rotorFrequency = Math.abs(slip) * G.gridFrequency;
  if (torque <= 0 || speed <= 0) return { connected: false, slip, rotorFrequency: 0, mechanical: 0, airGap: 0, statorPower: 0, rotorPower: 0, gridPower: 0, statorCurrent: 0, rotorCurrent: 0, statorVoltage: 0, rotorVoltage: 0, losses: none };
  const Rs = G.statorResistance * resistance, Rr = G.rotorResistance * resistance;
  const mechanical = torque * speed, windage = G.windage * S * (speed / synchronousSpeed) ** 2;
  // Potencia del entrehierro, por unidad: el par electromagnético por la velocidad del campo.
  const airGap = ((mechanical - windage) / speed) * synchronousSpeed / S;
  // El convertidor mantiene la corriente del estátor en fase con la tensión (sin reactiva): P_ag = I + Rs·I².
  const is = (Math.sqrt(1 + 4 * Rs * airGap) - 1) / (2 * Rs);
  // Convenio generador en el estátor. V = 1 + 0j; I_r = (V + (Rs + jXs)·Is) / jXm.
  const irRe = (Xs * is) / Xm, irIm = -(1 + Rs * is) / Xm;
  // Tensión del rotor: V_r = Rr·I_r + j·s·(Xr·I_r − Xm·Is).
  const vrRe = Rr * irRe - slip * Xr * irIm, vrIm = Rr * irIm + slip * (Xr * irRe - Xm * is);
  const ir2 = irRe * irRe + irIm * irIm, ir = Math.sqrt(ir2);
  const statorCurrent = is * baseCurrent, rotorCurrent = ir * baseCurrent * G.turnsRatio;
  const rotorPower = -(vrRe * irRe + vrIm * irIm) * S;
  const iron = S / G.ironResistance, gridSide = Math.abs(rotorPower) / (Math.sqrt(3) * G.statorVoltage);
  const converter = converterLoss(rotorCurrent) + converterLoss(gridSide), statorPower = is * S;
  return {
    connected: true, slip, rotorFrequency, mechanical, airGap: airGap * S, statorPower, rotorPower,
    gridPower: statorPower + rotorPower - iron - converter,
    statorCurrent, rotorCurrent, statorVoltage: G.statorVoltage, rotorVoltage: (Math.hypot(vrRe, vrIm) * G.statorVoltage) / G.turnsRatio,
    losses: { windage, statorCopper: Rs * is * is * S, rotorCopper: Rr * ir2 * S, iron, converter },
  };
}
