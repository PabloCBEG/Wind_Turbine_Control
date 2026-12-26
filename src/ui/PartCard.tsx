import { PART_BY_ID, SOURCE_LABEL, SYSTEMS } from '../content/parts';
import { useStore } from './store';

export function PartCard({ id }: { id: string }) {
  const p = PART_BY_ID[id];
  const isolate = useStore((s) => s.isolate), hidden = useStore((s) => !!s.hidden[id]);
  const { select, set, goTo, toggleHidden } = useStore.getState();
  const used = [...new Set(p.data.map((d) => d.source))];
  return (
    <aside className="card" aria-label={`Ficha: ${p.name}`}>
      <button className="close" aria-label="Cerrar ficha" onClick={() => select(null)}>×</button>
      <p className="system"><i style={{ background: SYSTEMS[p.system].color }} />{SYSTEMS[p.system].name}</p>
      <h2>{p.name}</h2>
      <p className="what">{p.what}</p>
      <div className="actions">
        <button onClick={() => goTo('pieza')} disabled={hidden}>Acercar</button>
        <button aria-pressed={isolate} onClick={() => set({ isolate: !isolate })} disabled={hidden}>Aislar</button>
        <button onClick={() => toggleHidden([id])}>{hidden ? 'Mostrar' : 'Ocultar'}</button>
      </div>
      <h3>Cómo funciona</h3>
      <p>{p.how}</p>
      <h3>Datos</h3>
      <dl>
        {p.data.map((d) => (
          <div key={d.label}><dt>{d.label}</dt><dd>{d.value}<span className={`source ${d.source}`}>{SOURCE_LABEL[d.source].name}</span></dd></div>
        ))}
      </dl>
      <ul className="legend">{used.map((s) => <li key={s}><b>{SOURCE_LABEL[s].name}:</b> {SOURCE_LABEL[s].help}.</li>)}</ul>
    </aside>
  );
}
