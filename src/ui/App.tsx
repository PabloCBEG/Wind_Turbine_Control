import { useState, type ReactNode } from 'react';
import { Scene } from '../scene/Scene';
import { Catalog } from './Catalog';
import { Controls } from './Controls';
import { useLab, type Panel } from './lab';
import { BladeBending } from './panels/BladeBending';
import { BladeSection } from './panels/BladeSection';
import { ControlPanel } from './panels/Control';
import { Curve } from './panels/Curve';
import { EnergyPanel } from './panels/Energy';
import { Experiments } from './panels/Experiments';
import { GridPanel } from './panels/Grid';
import { Learn } from './panels/Learn';
import { Life } from './panels/Life';
import { Measures } from './panels/Measures';
import { PartCard } from './PartCard';
import { Room } from './Room';
import { useStore, type View } from './store';

const VIEWS: [View, string][] = [
  ['conjunto', 'Conjunto'], ['rotor', 'Rotor'], ['buje', 'Buje'], ['gondola', 'Góndola'],
  ['multiplicadora', 'Multiplicadora'], ['generador', 'Generador'], ['base', 'Base'],
];

function Header() {
  const mode = useStore((s) => s.mode), view = useStore((s) => s.view.name);
  const room = useStore((s) => s.room), { setMode, goTo, set } = useStore.getState();
  return (
    <header>
      <h1>Aerogenerador 5 MW</h1>
      <nav aria-label="Vistas">
        {VIEWS.map(([id, name]) => <button key={id} aria-pressed={view === id} onClick={() => goTo(id)}>{name}</button>)}
      </nav>
      <button className="toggle room-toggle" aria-pressed={room} onClick={() => set({ room: !room, selected: null })}>Sala de control</button>
      <div className="segmented" role="group" aria-label="Modo de visualización">
        <button aria-pressed={mode === 'ingenieria'} onClick={() => setMode('ingenieria')}>Ingeniería</button>
        <button aria-pressed={mode === 'presentacion'} onClick={() => setMode('presentacion')}>Presentación</button>
      </div>
    </header>
  );
}

const RotorPanel = () => <><h3>Una sección de la pala</h3><BladeSection /><h3>La pala doblada</h3><BladeBending /><h3>Curva de potencia</h3><Curve /></>;
const PANELS: [Panel, string, () => ReactNode][] = [
  ['medidas', 'Medidas', Measures], ['rotor', 'Rotor', RotorPanel], ['energia', 'Energía', EnergyPanel], ['red', 'Red', GridPanel], ['control', 'Control', ControlPanel], ['vida', 'Vida', Life], ['aprender', 'Aprender', Learn], ['ensayos', 'Ensayos', Experiments],
];

/** Zona derecha: la ficha de la pieza elegida o uno de los paneles del laboratorio. */
function Side() {
  const selected = useStore((s) => s.selected), panel = useLab((s) => s.panel);
  const open = (p: Panel) => { useStore.getState().select(null); useLab.setState({ panel: !selected && panel === p ? null : p }); };
  return (
    <div className="side" data-open={!!selected || !!panel}>
      <nav aria-label="Laboratorio">{PANELS.map(([id, name]) => <button key={id} aria-pressed={!selected && panel === id} onClick={() => open(id)}>{name}</button>)}</nav>
      {selected ? <PartCard key={selected} id={selected} />
        : PANELS.map(([id, name, Body]) => id === panel && <section key={id} className="card lab" aria-label={name}><Body /></section>)}
    </div>
  );
}

export function App() {
  const mode = useStore((s) => s.mode), room = useStore((s) => s.room);
  const [catalog, setCatalog] = useState(() => innerWidth > 900);
  return (
    <div className={`app ${mode}${room ? ' in-room' : ''}`}>
      <div className="stage"><Scene /></div>
      <Header />
      {!room && <button className="catalog-toggle" aria-expanded={catalog} onClick={() => setCatalog(!catalog)}>{catalog ? 'Ocultar piezas' : 'Piezas'}</button>}
      {catalog && !room && <Catalog onPick={() => { if (innerWidth <= 900) setCatalog(false); }} />}
      {room ? <Room /> : <Side />}
      <Controls />
    </div>
  );
}
