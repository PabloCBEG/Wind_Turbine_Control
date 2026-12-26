/** Comprueba el reto en curso con cada muestra que llega del motor. */
import { create } from 'zustand';
import { CHALLENGES, type Goal, type LiveChallenge, type TestChallenge } from '../content/challenges';
import { summarize } from '../engine/experiment';
import { command, listeners, runExperiment, setClock, setInputs, useLab } from './lab';
import { record } from './progress';

interface Attempt {
  id: string | null;
  /** Segundos simulados seguidos cumpliendo todas las condiciones. */
  held: number; solved: boolean;
  /** Ensayo: avance de 0 a 1 mientras se calcula, y condiciones medidas en el último. */
  progress: number | null; result: Goal[] | null;
}
const idle: Attempt = { id: null, held: 0, solved: false, progress: null, result: null };
export const useAttempt = create<Attempt>(() => idle);
const find = (id: string | null) => CHALLENGES.find((c) => c.id === id);

let last = 0;
listeners.add((samples) => {
  const { id, solved } = useAttempt.getState(), c = find(id);
  if (!c || c.kind !== 'vivo' || solved) return;
  let { held } = useAttempt.getState();
  for (const s of samples) {
    const dt = s.time > last ? Math.min(0.2, s.time - last) : 0;
    last = s.time;
    held = c.goals(s, useLab.getState().inputs).every((g) => g.ok) ? held + dt : 0;
    if (held >= c.hold) { useAttempt.setState({ held: c.hold, solved: true }); record('challenges', c.id); return; }
  }
  useAttempt.setState({ held });
});

export function begin(c: LiveChallenge | TestChallenge) {
  useAttempt.setState({ ...idle, id: c.id });
  setInputs(c.start); command('rearm'); setClock({ running: true });
}
export const abandon = () => useAttempt.setState(idle);
export async function test(c: TestChallenge) {
  useAttempt.setState({ progress: 0, result: null, solved: false });
  const [run] = await runExperiment([c.scenario(useLab.getState().inputs)], (progress) => { if (useAttempt.getState().id === c.id) useAttempt.setState({ progress }); });
  if (useAttempt.getState().id !== c.id) return;
  const result = c.goals(summarize(run)), solved = result.every((g) => g.ok);
  useAttempt.setState({ progress: null, result, solved });
  if (solved) record('challenges', c.id);
}
