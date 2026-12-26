/**
 * Progreso del estudiante. En claude.ai se guarda en la zona privada de cada persona; en el resto, en el propio navegador.
 * Solo se añaden logros, así que unir dos copias nunca pierde nada.
 */
import { create } from 'zustand';

export type List = 'answers' | 'exercises' | 'challenges' | 'faults';
export type Saved = Record<List, string[]> & { /** Mejor nota de la evaluación, de 0 a 10. */ exam: number };
export type Place = 'buscando' | 'cuenta' | 'navegador' | 'ninguno';
const LISTS: List[] = ['answers', 'exercises', 'challenges', 'faults'];
const EMPTY: Saved = { answers: [], exercises: [], challenges: [], faults: [], exam: 0 };

/** Admite datos ajenos o antiguos: se queda solo con lo que tiene la forma esperada. */
export function merge(a: Saved, raw: unknown): Saved {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out = { ...a };
  for (const k of LISTS) out[k] = [...new Set([...a[k], ...(Array.isArray(b[k]) ? (b[k] as unknown[]).filter((x): x is string => typeof x === 'string') : [])])];
  if (typeof b.exam === 'number' && b.exam >= 0 && b.exam <= 10) out.exam = Math.max(a.exam, b.exam);
  return out;
}

export const useProgress = create<Saved & { place: Place }>(() => ({ ...EMPTY, place: 'buscando' }));
const current = (): Saved => { const { answers, exercises, challenges, faults, exam } = useProgress.getState(); return { answers, exercises, challenges, faults, exam }; };

interface Snapshot { exists: boolean; data: () => Record<string, unknown> | undefined; metadata: { fromCache: boolean } }
interface Doc { onSnapshot: (next: (s: Snapshot) => void, error: () => void) => () => void; set: (d: Record<string, unknown>) => Promise<void> }
interface Host { claude?: { use?: (name: string) => Promise<unknown> } }

let write: ((s: Saved) => Promise<void> | void) | null = null;
let busy = false, dirty = false;
/** Una escritura cada vez; los cambios que lleguen mientras tanto se guardan juntos después. */
async function save() {
  if (!write) return; // se guardará al terminar de leer lo que hubiera
  dirty = true;
  if (busy) return;
  busy = true;
  try { while (dirty && write) { dirty = false; await write(current()); } } catch { write = null; useProgress.setState({ place: 'ninguno' }); }
  busy = false;
}
export function record(list: List, id: string) {
  const s = useProgress.getState();
  if (s[list].includes(id)) return;
  useProgress.setState({ [list]: [...s[list], id] }); void save();
}
export function recordExam(score: number) {
  if (score <= useProgress.getState().exam) return;
  useProgress.setState({ exam: score }); void save();
}
export function clearProgress() { useProgress.setState(EMPTY); void save(); }

const KEY = 'laboratorio-aerogenerador';
async function connect() {
  const host = (window as Host).claude;
  if (!host?.use) {
    try { useProgress.setState({ ...merge(current(), JSON.parse(localStorage.getItem(KEY) ?? 'null')), place: 'navegador' }); write = (s) => localStorage.setItem(KEY, JSON.stringify(s)); void save(); }
    catch { useProgress.setState({ place: 'ninguno' }); }
    return;
  }
  const none = () => { write = null; useProgress.setState({ place: 'ninguno' }); };
  const [db, user] = await Promise.all([host.use('db'), host.use('user')]) as [{ doc: (p: string) => Doc } | null, { id: () => Promise<string | null> } | null];
  const id = await user?.id();
  if (!db || !id) return none();
  const doc = db.doc(`data/users/${id}/progreso`);
  // Hasta que el servidor confirme lo guardado no se escribe: una copia local antigua podría pisar lo hecho en otro equipo.
  const stop = doc.onSnapshot((snap) => {
    if (snap.metadata.fromCache) return;
    stop();
    const before = JSON.stringify(merge(EMPTY, snap.data()));
    useProgress.setState({ ...merge(current(), snap.data()), place: 'cuenta' });
    write = (s) => doc.set({ ...s });
    if (JSON.stringify(current()) !== before) void save();
  }, none);
}
void connect().catch(() => useProgress.setState({ place: 'ninguno' }));
