/** Enlace con el motor: entradas del usuario, último estado calculado e historial. No calcula física. */
import { create } from 'zustand';
import { SITE, type Site } from '../engine/annual';
import { UPKEEP, type Upkeep } from '../engine/maintenance';
import type { CurvePoint, Frame, Reply, Request, Scenario } from '../engine/protocol';
import { DEFAULTS, type Inputs, type Sample } from '../engine/simulation';
import EngineWorker from '../engine/worker?worker&inline';
import { LIMITS } from '../model/turbine';

export type Panel = 'medidas' | 'rotor' | 'energia' | 'red' | 'control' | 'vida' | 'aprender' | 'ensayos';
interface Lab {
  inputs: Inputs; running: boolean; timeScale: number; panel: Panel | null;
  /** Último estado del motor, refrescado unas 10 veces por segundo para los números de pantalla. */
  frame: Frame | null;
  curve: CurvePoint[] | null;
  /** Emplazamiento con el que se calcula la energía de un año. */
  site: Site;
  /** Plan de mantenimiento; la producción media sale del emplazamiento. */
  upkeep: Omit<Upkeep, 'power'>;
}
export const HISTORY = 60; // s

/** Estado a ritmo de fotograma; se lee en el bucle de dibujo sin pasar por React. */
export const live = { frame: null as Frame | null, stamp: 0, history: [] as Sample[],
  /** Una muestra por segundo de los últimos diez minutos, para las tendencias. */
  trend: [] as Sample[] };
export const TREND = 600; // s

/** Segundos simulados desde el último estado recibido: solo sirven para dibujar entre dos estados. */
export function sinceFrame() {
  const { running, timeScale } = useLab.getState();
  return live.frame ? live.frame.pending + (running ? Math.min(0.25, (performance.now() - live.stamp) / 1000) * timeScale : 0) : 0;
}
export const simTime = () => (live.frame ? live.frame.sample.time + sinceFrame() : 0);

export const useLab = create<Lab>(() => ({ inputs: DEFAULTS, running: true, timeScale: 1, panel: innerWidth > 900 ? 'medidas' : null, frame: null, curve: null, site: SITE, upkeep: UPKEEP }));

/** Avisa de cada tanda de muestras nuevas; lo usan los retos. */
export const listeners = new Set<(samples: Sample[]) => void>();

const engine = new EngineWorker(), bench = new EngineWorker();
const ask = (w: Worker, m: Request) => w.postMessage(m);
let shown = 0, job = 0;
engine.onmessage = ({ data }: MessageEvent<Reply>) => {
  if (data.type !== 'frame') return;
  live.frame = data.frame; live.stamp = performance.now();
  const h = live.history, { trend } = live;
  if (h.length && data.frame.history[0]?.time === 0) h.length = trend.length = 0; // se ha reiniciado
  h.push(...data.frame.history);
  for (const s of data.frame.history) if (!trend.length || s.time - trend.at(-1)!.time > 0.99) trend.push(s);
  if (trend.length > TREND) trend.splice(0, trend.length - TREND);
  const from = h.findIndex((s) => s.time >= data.frame.sample.time - HISTORY);
  if (from > 0) h.splice(0, from);
  for (const f of listeners) f(data.frame.history);
  if (live.stamp - shown > 95 || !useLab.getState().running) { shown = live.stamp; useLab.setState({ frame: data.frame }); }
};

const jobs = new Map<number, (r: Reply) => void>();
bench.onmessage = ({ data }: MessageEvent<Reply>) => { if ('id' in data) jobs.get(data.id)?.(data); };

const clamp = (v: number, l: { min: number; max: number }) => Math.min(l.max, Math.max(l.min, Number.isFinite(v) ? v : 0));
export function setInputs(patch: Partial<Inputs>) {
  const p = { ...patch };
  for (const k of ['wind', 'shear', 'pitch', 'yaw', 'direction', 'reactive', 'kp', 'ki', 'kd', 'torqueGain', 'turbulence', 'shaving'] as const) if (p[k] !== undefined) p[k] = clamp(p[k], LIMITS[k]);
  const { shear, shaving } = useLab.getState().inputs;
  useLab.setState((s) => ({ inputs: { ...s.inputs, ...p } }));
  ask(engine, { type: 'inputs', patch: p });
  if ((p.shear ?? shear) !== shear || (p.shaving ?? shaving) !== shaving) requestCurve();
}
export function setClock(c: { running?: boolean; timeScale?: number }) {
  useLab.setState(c);
  const s = useLab.getState();
  ask(engine, { type: 'clock', running: s.running, scale: s.timeScale });
}
export const command = (type: 'gust' | 'rearm' | 'restart') => ask(engine, { type });

/** Arranca; si había saltado una protección, la rearma cuando el motor lo permite. */
export function startTurbine() { setInputs({ order: 'marcha' }); command('rearm'); }

export function runCurve(inputs: Partial<Inputs>): Promise<CurvePoint[]> {
  const id = ++job;
  return new Promise((resolve) => {
    jobs.set(id, (r) => { if (r.type === 'curve') { jobs.delete(id); resolve(r.points); } });
    ask(bench, { type: 'curve', id, inputs: { ...DEFAULTS, ...inputs } });
  });
}
let latest = 0, curveTimer: ReturnType<typeof setTimeout> | undefined;
function requestCurve() {
  clearTimeout(curveTimer);
  curveTimer = setTimeout(() => {
    const turn = ++latest, { shear, shaving } = useLab.getState().inputs;
    useLab.setState({ curve: null });
    void runCurve({ shear, shaving }).then((curve) => { if (turn === latest) useLab.setState({ curve }); }); // si se ha pedido otra después, esta ya no vale
  }, 250);
}
export function runExperiment(scenarios: Scenario[], onProgress: (done: number) => void): Promise<Sample[][]> {
  const id = ++job;
  return new Promise((resolve) => {
    jobs.set(id, (r) => { if (r.type === 'progress') onProgress(r.done); if (r.type === 'experiment') { jobs.delete(id); resolve(r.runs); } });
    ask(bench, { type: 'experiment', id, scenarios });
  });
}
export function resetLab() {
  useLab.setState({ inputs: DEFAULTS, running: true, timeScale: 1, site: SITE, upkeep: UPKEEP });
  ask(engine, { type: 'inputs', patch: DEFAULTS });
  setClock({}); command('restart'); requestCurve();
}
ask(engine, { type: 'inputs', patch: DEFAULTS });
requestCurve();
