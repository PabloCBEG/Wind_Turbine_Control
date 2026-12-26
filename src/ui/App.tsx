import { useState } from 'react';
import { Scene } from '../scene/Scene';
import { Catalog } from './Catalog';
import { Controls } from './Controls';
import { PartCard } from './PartCard';
import { useStore, type View } from './store';

const VIEWS: [View, string][] = [
  ['conjunto', 'Conjunto'], ['rotor', 'Rotor'], ['buje', 'Buje'], ['gondola', 'Góndola'],
  ['multiplicadora', 'Multiplicadora'], ['generador', 'Generador'], ['base', 'Base'],
];

function Header() {
  const mode = useStore((s) => s.mode), view = useStore((s) => s.view.name);
  const { setMode, goTo } = useStore.getState();
  return (
    <header>
      <h1>Aerogenerador 5 MW</h1>
      <nav aria-label="Vistas">
        {VIEWS.map(([id, name]) => <button key={id} aria-pressed={view === id} onClick={() => goTo(id)}>{name}</button>)}
      </nav>
      <div className="segmented" role="group" aria-label="Modo de visualización">
        <button aria-pressed={mode === 'ingenieria'} onClick={() => setMode('ingenieria')}>Ingeniería</button>
        <button aria-pressed={mode === 'presentacion'} onClick={() => setMode('presentacion')}>Presentación</button>
      </div>
    </header>
  );
}

export function App() {
  const mode = useStore((s) => s.mode), selected = useStore((s) => s.selected);
  const [catalog, setCatalog] = useState(() => innerWidth > 900);
  return (
    <div className={`app ${mode}`}>
      <div className="stage"><Scene /></div>
      <Header />
      <button className="catalog-toggle" aria-expanded={catalog} onClick={() => setCatalog(!catalog)}>{catalog ? 'Ocultar piezas' : 'Piezas'}</button>
      {catalog && <Catalog onPick={() => { if (innerWidth <= 900) setCatalog(false); }} />}
      {selected && <PartCard key={selected} id={selected} />}
      <Controls />
    </div>
  );
}
