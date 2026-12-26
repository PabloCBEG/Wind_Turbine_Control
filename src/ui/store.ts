import { create } from 'zustand';

export type Mode = 'ingenieria' | 'presentacion';
export type View = 'conjunto' | 'rotor' | 'buje' | 'gondola' | 'multiplicadora' | 'generador' | 'base';

interface State {
  mode: Mode; selected: string | null; hovered: string | null; hidden: Record<string, boolean>;
  /** Sala de control en lugar del laboratorio. */
  room: boolean;
  isolate: boolean; explode: number; section: boolean; translucent: boolean; guides: boolean;
  /** Fuerzas en las palas y perfil del viento. */
  vectors: boolean;
  view: { name: View | 'pieza'; n: number };
}
interface Actions {
  set: (p: Partial<State>) => void;
  setMode: (m: Mode) => void;
  select: (id: string | null) => void;
  toggleHidden: (ids: string[]) => void;
  goTo: (v: View | 'pieza') => void;
  reset: () => void;
}

const initial: State = {
  mode: 'ingenieria', selected: null, hovered: null, hidden: {}, room: false, isolate: false, explode: 0, section: false,
  translucent: true, guides: true, vectors: true, view: { name: 'conjunto', n: 0 },
};

export const useStore = create<State & Actions>((set) => ({
  ...initial,
  set: (p) => set(p),
  // Cada modo parte de su propio ajuste; después se puede cambiar a mano.
  setMode: (mode) => set(mode === 'presentacion'
    ? { mode, translucent: false, guides: false, vectors: false, section: false, explode: 0, isolate: false }
    : { mode, translucent: true, guides: true, vectors: true }),
  select: (selected) => set((s) => ({ selected, isolate: selected ? s.isolate : false })),
  toggleHidden: (ids) => set((s) => {
    const hide = ids.some((id) => !s.hidden[id]);
    return { hidden: { ...s.hidden, ...Object.fromEntries(ids.map((id) => [id, hide])) } };
  }),
  goTo: (name) => set((s) => ({ view: { name, n: s.view.n + 1 } })),
  reset: () => set((s) => ({ ...initial, view: { name: 'conjunto', n: s.view.n + 1 } })),
}));
