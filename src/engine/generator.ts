/**
 * Generador de inducción doblemente alimentado (DFIG) en régimen senoidal, con el estátor unido a una red rígida.
 * Resuelve el circuito equivalente por fase para un par, una velocidad y una potencia reactiva. Da las consignas del
 * convertidor y el punto de equilibrio del modelo dinámico de electrical.ts. Módulo puro; entradas y salidas en SI.
 */
import { GENERATOR as G, synchronousRpm, RPM } from '../model/turbine';

export const synchronousSpeed = synchronousRpm * RPM;
/** Bases del sistema por unidad. */
export const BASE = { power: G.ratedApparent, voltage: G.statorVoltage, current: G.ratedApparent / (Math.sqrt(3) * G.statorVoltage) } as const;
const S = BASE.power;
export const REACTANCE = { stator: G.statorLeakage + G.magnetizing, rotor: G.rotorLeakage + G.magnetizing, mutual: G.magnetizing } as const;
const { stator: Xs, rotor: Xr, mutual: Xm } = REACTANCE;
/** Corriente eficaz máxima prevista en el rotor; dimensiona las válvulas. */
const ratedValve = 2 * BASE.current * G.turnsRatio * G.maxRotorCurrent;

export interface GeneratorState {
  connected: boolean;
  /** Deslizamiento: (velocidad del campo − velocidad del rotor) / velocidad del campo. */
  slip: number;
  /** Frecuencia de las corrientes del rotor, Hz. */
  rotorFrequency: number;
  /** Potencias, W. `rotorPower` es positiva si sale del rotor hacia la red. `gridPower` es la potencia en bornes, antes del transformador. */
  mechanical: number; airGap: number; statorPower: number; rotorPower: number; gridPower: number;
  /** Potencia reactiva entregada en bornes, var. `reactiveLimited`: la corriente máxima impide dar la pedida. */
  reactive: number; reactiveLimited: boolean;
  /** Corrientes de fase, A, y tensiones entre fases, V. Las del rotor, en sus propios devanados. */
  statorCurrent: number; rotorCurrent: number; statorVoltage: number; rotorVoltage: number;
  losses: { windage: number; statorCopper: number; rotorCopper: number; iron: number; converter: number };
}

export const IRON_LOSS = S / G.ironResistance;
export const windageLoss = (speed: number) => G.windage * S * (speed / synchronousSpeed) ** 2;
/** Pérdidas de un puente trifásico para una corriente eficaz, W. */
export const converterLoss = (current: number) => 3 * (G.valveDrop * ((2 * Math.SQRT2) / Math.PI) * current + (G.valveResistance / ratedValve) * current * current);

export type Phasor = readonly [re: number, im: number];
export interface Phasors { stator: Phasor; rotor: Phasor; rotorVoltage: Phasor; reactive: number; limited: boolean }

/**
 * Fasores por unidad con la tensión del estátor como referencia. Corriente del estátor saliente; la del rotor, entrante.
 * @param airGap potencia del entrehierro, por unidad
 * @param reactive potencia reactiva pedida, por unidad; se recorta si alguna corriente supera su máximo
 */
export function phasors(airGap: number, slip: number, reactive = 0, resistance = 1): Phasors {
  const Rs = G.statorResistance * resistance, Rr = G.rotorResistance * resistance;
  const solve = (q: number) => {
    // S = V·Is* da Is = ia − j·q, y el entrehierro recibe P_ag = ia + Rs·|Is|².
    const ib = -q, ia = (Math.sqrt(1 + 4 * Rs * (airGap - Rs * ib * ib)) - 1) / (2 * Rs);
    // V = 1 + 0j; I_r = (V + (Rs + jXs)·Is) / jXm.
    const re = (Rs * ib + Xs * ia) / Xm, im = -(1 + Rs * ia - Xs * ib) / Xm;
    return { stator: [ia, ib] as Phasor, rotor: [re, im] as Phasor };
  };
  const fits = (x: ReturnType<typeof solve>) => Math.hypot(...x.stator) <= G.maxStatorCurrent && Math.hypot(...x.rotor) <= G.maxRotorCurrent;
  let q = reactive, x = solve(q), limited = false;
  if (q !== 0 && !fits(x)) {
    limited = true;
    let lo = 0, hi = 1;
    for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (fits(solve(reactive * m))) lo = m; else hi = m; }
    q = reactive * lo; x = solve(q);
  }
  const [ia, ib] = x.stator, [re, im] = x.rotor;
  // V_r = Rr·I_r + j·s·(Xr·I_r − Xm·Is).
  return { ...x, rotorVoltage: [Rr * re - slip * (Xr * im - Xm * ib), Rr * im + slip * (Xr * re - Xm * ia)], reactive: q, limited };
}

/** Potencia del entrehierro, por unidad, para un par en el eje. */
export const airGapPower = (torque: number, speed: number) => ((torque - windageLoss(speed) / speed) * synchronousSpeed) / S;

/**
 * Punto de equilibrio completo.
 * @param torque par en el eje del generador, N·m, positivo al generar
 * @param speed velocidad del eje, rad/s
 * @param resistance multiplica las resistencias de los devanados (para ensayos)
 * @param reactive potencia reactiva pedida, var
 */
export function generator(torque: number, speed: number, resistance = 1, reactive = 0): GeneratorState {
  const slip = 1 - speed / synchronousSpeed;
  if (torque <= 0 || speed <= 0) return disconnected(slip);
  const airGap = airGapPower(torque, speed), x = phasors(airGap, slip, reactive / S, resistance);
  const is = Math.hypot(...x.stator), ir = Math.hypot(...x.rotor);
  const rotorPower = -(x.rotorVoltage[0] * x.rotor[0] + x.rotorVoltage[1] * x.rotor[1]) * S;
  return assemble({ torque, speed, airGap: airGap * S, statorPower: x.stator[0] * S, rotorPower, is, ir, vr: Math.hypot(...x.rotorVoltage), gridSide: Math.abs(rotorPower) / S, reactive: x.reactive * S, limited: x.limited, resistance });
}

export const disconnected = (slip: number): GeneratorState => ({
  connected: false, slip, rotorFrequency: 0, mechanical: 0, airGap: 0, statorPower: 0, rotorPower: 0, gridPower: 0, reactive: 0, reactiveLimited: false,
  statorCurrent: 0, rotorCurrent: 0, statorVoltage: 0, rotorVoltage: 0, losses: { windage: 0, statorCopper: 0, rotorCopper: 0, iron: 0, converter: 0 },
});

/** Pasa a SI y añade las pérdidas. Lo comparten el punto de equilibrio y el modelo dinámico. */
export function assemble(x: {
  torque: number; speed: number; airGap: number; statorPower: number; rotorPower: number; is: number; ir: number; vr: number; gridSide: number;
  reactive: number; limited: boolean; resistance: number;
  /** Potencia activa del convertidor de red, W, si no coincide con la del rotor porque el bus está cargando o descargando. */
  gridSidePower?: number;
}): GeneratorState {
  const slip = 1 - x.speed / synchronousSpeed, rotorCurrent = x.ir * BASE.current * G.turnsRatio;
  const converter = converterLoss(rotorCurrent) + converterLoss(x.gridSide * BASE.current);
  const losses = { windage: windageLoss(x.speed), statorCopper: G.statorResistance * x.resistance * x.is ** 2 * S, rotorCopper: G.rotorResistance * x.resistance * x.ir ** 2 * S, iron: IRON_LOSS, converter };
  return {
    connected: true, slip, rotorFrequency: Math.abs(slip) * G.gridFrequency, mechanical: x.torque * x.speed, airGap: x.airGap,
    statorPower: x.statorPower, rotorPower: x.rotorPower, gridPower: x.statorPower + (x.gridSidePower ?? x.rotorPower - converter) - IRON_LOSS,
    reactive: x.reactive, reactiveLimited: x.limited,
    statorCurrent: x.is * BASE.current, rotorCurrent, statorVoltage: G.statorVoltage, rotorVoltage: (x.vr * G.statorVoltage) / G.turnsRatio, losses,
  };
}
