/** Mensajes entre la interfaz y el motor, que corre en un Web Worker. */
import type { Section } from './aero';
import type { Event } from './monitor';
import type { Scope } from './electrical';
import type { Inputs, Sample } from './simulation';

export interface Scenario {
  name: string;
  /** Condiciones de partida: la simulación empieza en su punto estacionario. */
  start: Partial<Inputs>;
  /** Cambio aplicado en el instante `CHANGE_AT`. */
  change: Partial<Inputs>;
  /** Duración, s, si no basta con la habitual. */
  duration?: number;
}
/** Instante del cambio y duración de los ensayos, s. */
export const CHANGE_AT = 10;
export const DURATION = 90;
/** Intervalo entre muestras guardadas, en pasos de integración. */
export const RECORD_EVERY = 5;

export interface CurvePoint { wind: number; omega: number; pitch: number; electric: number; thrust: number; cp: number; available: number }
export interface Frame { sample: Sample; sections: Section[][]; history: Sample[]; scope: Scope; log: Event[]; canRearm: boolean; gusting: boolean; pending: number }

export type Request =
  | { type: 'inputs'; patch: Partial<Inputs> }
  | { type: 'clock'; running: boolean; scale: number }
  | { type: 'gust' } | { type: 'rearm' } | { type: 'restart' }
  | { type: 'curve'; id: number; inputs: Inputs }
  | { type: 'experiment'; id: number; scenarios: Scenario[] };
export type Reply =
  | { type: 'frame'; frame: Frame }
  | { type: 'curve'; id: number; points: CurvePoint[] }
  | { type: 'progress'; id: number; done: number }
  | { type: 'experiment'; id: number; runs: Sample[][] };
