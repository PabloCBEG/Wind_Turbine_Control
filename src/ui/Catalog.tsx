import { PARTS, SYSTEMS, type SystemId } from '../content/parts';
import { useStore } from './store';

const Eye = ({ off }: { off: boolean }) => (
  <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <path d="M1.8 10S4.8 4.6 10 4.6 18.2 10 18.2 10 15.2 15.4 10 15.4 1.8 10 1.8 10Z" /><circle cx="10" cy="10" r="2.4" />
    {off && <path d="M3 17 17 3" />}
  </svg>
);

const REPO = 'https://github.com/PabloCBEG/Wind_Turbine_Control';

/** Lista de componentes por subsistema, con visibilidad individual y por grupo. */
export function Catalog({ onPick }: { onPick: () => void }) {
  const hidden = useStore((s) => s.hidden), selected = useStore((s) => s.selected), hovered = useStore((s) => s.hovered);
  const { select, set, toggleHidden } = useStore.getState();
  const anyHidden = Object.values(hidden).some(Boolean);
  return (
    <aside className="catalog" aria-label="Componentes">
      {(Object.keys(SYSTEMS) as SystemId[]).map((sys) => {
        const parts = PARTS.filter((p) => p.system === sys), ids = parts.map((p) => p.id), off = ids.every((id) => hidden[id]);
        return (
          <section key={sys}>
            <h2>
              <i style={{ background: SYSTEMS[sys].color }} />{SYSTEMS[sys].name}
              <button className="eye" aria-pressed={!off} aria-label={`${off ? 'Mostrar' : 'Ocultar'} ${SYSTEMS[sys].name}`} onClick={() => toggleHidden(ids)}><Eye off={off} /></button>
            </h2>
            <ul>
              {parts.map((p) => (
                <li key={p.id} className={[selected === p.id && 'on', hovered === p.id && 'over', hidden[p.id] && 'off'].filter(Boolean).join(' ')}>
                  <button className="pick" data-part={p.id} onClick={() => { select(p.id); onPick(); }}
                    onPointerEnter={() => set({ hovered: p.id })} onPointerLeave={() => set({ hovered: null })}>{p.name}</button>
                  <button className="eye" aria-pressed={!hidden[p.id]} aria-label={`${hidden[p.id] ? 'Mostrar' : 'Ocultar'} ${p.name}`} onClick={() => toggleHidden([p.id])}><Eye off={!!hidden[p.id]} /></button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {anyHidden && <button className="show-all" onClick={() => set({ hidden: {} })}>Mostrar todas</button>}
      <p className="about">Simulador educativo: no sirve para diseñar ni operar una turbina real. <a href={`${REPO}/blob/main/docs/MODELO.md`} target="_blank" rel="noreferrer">Hipótesis y límites</a> · <a href={REPO} target="_blank" rel="noreferrer">Código y licencias</a></p>
    </aside>
  );
}
