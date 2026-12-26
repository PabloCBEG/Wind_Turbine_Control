/**
 * Vigilancia: convierte medidas en avisos y registra lo que ocurre. No conoce el fallo provocado, solo sus síntomas.
 * Cada aviso se activa a un nivel y se retira a otro más bajo, para que no parpadee.
 */
import { MONITOR as M, THERMAL as T } from '../model/turbine';
import type { Status, Trip } from './simulation';

export type Alarm = 'aceite' | 'devanado' | 'vibracion' | 'velocidad' | 'orientacion' | 'produccion' | 'paso';
export interface Event { time: number; kind: 'aviso' | 'fin' | 'parada' | 'estado'; code: Alarm | Trip | Status }
export interface Readings { oil: number; winding: number; vibration: number; speed: number; yaw: number; production: number | null; pitchError: number }

const RULES: Record<Alarm, (r: Readings) => [value: number, on: number, off: number]> = {
  aceite: (r) => [r.oil, T.oil.warning, T.oil.warning - 5],
  devanado: (r) => [r.winding, T.winding.warning, T.winding.warning - 8],
  vibracion: (r) => [r.vibration, M.vibration.warning, 0.7 * M.vibration.warning],
  velocidad: (r) => [r.speed, M.speed, M.speed - 0.05],
  orientacion: (r) => [Math.abs(r.yaw), M.yaw, M.yaw - 5],
  produccion: (r) => [1 - (r.production ?? 1), 1 - M.production, 1 - M.production - 0.05],
  paso: (r) => [r.pitchError, M.pitchError, M.pitchError / 2],
};

export class Monitor {
  active: Alarm[] = [];
  log: Event[] = [];
  private group: string | null = null;
  note(e: Event) { this.log = [...this.log.slice(-99), e]; }
  update(time: number, r: Readings) {
    for (const [code, rule] of Object.entries(RULES) as [Alarm, (typeof RULES)[Alarm]][]) {
      const [value, on, off] = rule(r), was = this.active.includes(code);
      if (!was && value > on) { this.active = [...this.active, code]; this.note({ time, kind: 'aviso', code }); }
      else if (was && value < off) { this.active = this.active.filter((a) => a !== code); this.note({ time, kind: 'fin', code }); }
    }
  }
  state(time: number, status: Status) {
    const group = status === 'nominal' ? 'parcial' : status; // con turbulencia se alternan: no es un suceso
    if (group !== this.group && group !== 'parada') this.note({ time, kind: 'estado', code: group });
    this.group = group;
  }
}
