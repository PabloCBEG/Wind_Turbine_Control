/** Ensayos comparables: cada escenario parte de su punto estacionario y cambia una condición a los 10 s. */
import { CHANGE_AT, DURATION, RECORD_EVERY, type Scenario } from './protocol';
import { equivalentLoad, WOHLER } from './fatigue';
import { Simulation, STEP, type Sample } from './simulation';

export function* runScenario(s: Scenario): Generator<number, Sample[]> {
  const sim = new Simulation(s.start), out = [sim.sample()], total = Math.round((s.duration ?? DURATION) / STEP), at = Math.round(CHANGE_AT / STEP);
  for (let i = 0; i < total; i++) {
    if (i === at) sim.set(s.change);
    sim.step();
    if ((i + 1) % RECORD_EVERY === 0) out.push(sim.sample());
    if (i % 100 === 0) yield i / total;
  }
  return out;
}

export interface Summary { wind: number; windPower: number; rpm: number; pitch: number; electricPower: number; generatorRpm: number; losses: number; reactive: number; statorCurrent: number; rotorCurrent: number; cp: number | null; thrust: number; peakRpm: number;
  /** Cuánto pasa la velocidad del rotor de su valor final, %, y segundos desde el cambio hasta quedar a menos del 1 % de él (null: no se estabiliza). */
  overshoot: number; settling: number | null; peakShaft: number;
  /** Desde el cambio: desviación típica de la potencia, W; variación de la flexión de una pala, N·m; vibración máxima, m/s². */
  powerSpread: number; bendingRange: number; vibration: number; oil: number;
  /** Cargas equivalentes de fatiga a un ciclo por segundo: flexión en la raíz de pala, N·m, y tensión en la base de la torre, Pa. */
  bladeFatigue: number; towerFatigue: number; tipMax: number; tripped: boolean }
/** Medias de los últimos 10 s, cuando el transitorio ya ha pasado, y velocidad máxima de todo el ensayo. */
export function summarize(run: Sample[]): Summary {
  const last = run.at(-1)!.time, end = run.filter((s) => s.time > last - 10), mean = (f: (s: Sample) => number) => end.reduce((t, s) => t + f(s), 0) / end.length;
  const windPower = mean((s) => s.windPower), omega = mean((s) => s.omega), peak = Math.max(...run.map((s) => s.omega));
  const outside = run.filter((s) => s.time > CHANGE_AT && Math.abs(s.omega - omega) > 0.01 * omega).at(-1)?.time ?? CHANGE_AT;
  const after = run.filter((s) => s.time >= CHANGE_AT), power = after.map((s) => s.electricPower), average = power.reduce((a, b) => a + b, 0) / power.length, bend = after.map((s) => s.bending);
  return {
    wind: mean((s) => s.wind), windPower, rpm: mean((s) => s.omega) * (30 / Math.PI), pitch: mean((s) => s.pitch) * (180 / Math.PI),
    electricPower: mean((s) => s.electricPower), generatorRpm: mean((s) => s.generatorSpeed) * (30 / Math.PI),
    losses: mean((s) => s.gearboxLoss + (s.generator.connected ? s.generator.mechanical - s.generator.gridPower : 0)),
    reactive: mean((s) => s.generator.reactive), statorCurrent: mean((s) => s.generator.statorCurrent), rotorCurrent: mean((s) => s.generator.rotorCurrent),
    cp: windPower > 0 ? mean((s) => s.rotorPower) / windPower : null, thrust: mean((s) => s.thrust),
    peakRpm: peak * (30 / Math.PI),
    overshoot: omega > 0.05 ? 100 * (peak / omega - 1) : 0, settling: omega > 0.05 && outside < last - 10 ? outside - CHANGE_AT : null,
    peakShaft: Math.max(...run.map((s) => Math.abs(s.shaftTorque))),
    powerSpread: Math.sqrt(power.reduce((a, p) => a + (p - average) ** 2, 0) / power.length), bendingRange: Math.max(...bend) - Math.min(...bend), vibration: Math.max(...after.map((s) => s.vibration)), oil: run.at(-1)!.oil,
    bladeFatigue: equivalentLoad(bend, last - CHANGE_AT, WOHLER.blade), towerFatigue: equivalentLoad(after.map((s) => s.towerStress), last - CHANGE_AT, WOHLER.tower), tipMax: Math.max(...after.map((s) => s.tipDeflection)), tripped: run.some((s) => s.trip),
  };
}

const n = (v: number | null, d = 4) => (v === null ? '' : v.toFixed(d));
/** CSV con punto decimal y coma como separador; las unidades van en la cabecera. */
export function toCsv(runs: { name: string; samples: Sample[] }[]): string {
  const head = 'escenario,tiempo_s,viento_m_s,velocidad_rotor_rpm,paso_grados,potencia_viento_W,potencia_rotor_W,potencia_electrica_W,Cp,TSR,par_rotor_N_m,par_generador_N_m,empuje_N,velocidad_generador_rpm,par_eje_lento_N_m,torsion_eje_grados,perdidas_multiplicadora_W,deslizamiento,potencia_estator_W,potencia_rotor_generador_W,corriente_estator_A,corriente_rotor_A,potencia_reactiva_var,tension_bus_V,potencia_red_W,interruptor,orientacion_gondola_grados,direccion_viento_grados,par_freno_N_m,error_veleta_grados,desplazamiento_gondola_m,vibracion_m_s2,temperatura_aceite_C,temperatura_devanados_C,flexion_raiz_pala_N_m,desplazamiento_punta_m,deformacion_pala,tension_torre_Pa,estado';
  return [head, ...runs.flatMap((r) => r.samples.map((s) => [
    `"${r.name}"`, n(s.time, 2), n(s.wind, 3), n(s.omega * (30 / Math.PI)), n(s.pitch * (180 / Math.PI)), n(s.windPower, 0), n(s.rotorPower, 0),
    n(s.electricPower, 0), n(s.cp), n(s.tsr), n(s.torque, 0), n(s.generatorTorque, 1), n(s.thrust, 0),
    n(s.generatorSpeed * (30 / Math.PI), 2), n(s.shaftTorque, 0), n(s.twist * (180 / Math.PI)), n(s.gearboxLoss, 0), n(s.generator.slip), n(s.generator.statorPower, 0),
    n(s.generator.rotorPower, 0), n(s.generator.statorCurrent, 1), n(s.generator.rotorCurrent, 1), n(s.generator.reactive, 0), n(s.generator.dcVoltage, 1), n(s.exportPower, 0), s.generator.breaker, n(s.heading, 2), n(s.direction, 2), n(s.brakeTorque, 0), n(s.measuredYaw, 2), n(s.sway), n(s.vibration), n(s.oil, 2), n(s.winding, 2), n(s.bending, 0), n(s.tipDeflection, 3), n(s.bladeStrain, 6), n(s.towerStress, 0), s.status,
  ].join(',')))].join('\r\n') + '\r\n';
}
