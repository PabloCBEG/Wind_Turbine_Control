import { useState, type ReactNode } from 'react';
import { DEG, LIMITS } from '../model/turbine';
import { COLORS } from '../scene/Vectors';
import { nf } from './format';
import { command, resetLab, setClock, setInputs, startTurbine, useLab } from './lab';
import { Slider } from './Slider';
import { useStore } from './store';

const Toggle = ({ on, onClick, disabled, children }: { on: boolean; onClick: () => void; disabled?: boolean; children: ReactNode }) => (
  <button className="toggle" aria-pressed={on} disabled={disabled} onClick={onClick}>{children}</button>
);

function Inspect() {
  const s = useStore();
  return (
    <div className="group inspect">
      <Slider id="despiece" label="Despiece" value={Math.round(s.explode * 100)} min={0} max={100} step={1} unit="%" onChange={(v) => s.set({ explode: v / 100 })} />
      <div className="toggles">
        <Toggle on={s.section} onClick={() => s.set({ section: !s.section })}>Corte</Toggle>
        <Toggle on={s.translucent} disabled={s.section} onClick={() => s.set({ translucent: !s.translucent })}>Carcasas translúcidas</Toggle>
        <Toggle on={s.guides} disabled={s.explode >= 0.02} onClick={() => s.set({ guides: !s.guides })}>Ejes y cotas</Toggle>
        <Toggle on={s.vectors} disabled={s.explode >= 0.02} onClick={() => s.set({ vectors: !s.vectors })}>Fuerzas y viento</Toggle>
        <button className="toggle plain" onClick={() => { s.reset(); resetLab(); }}>Restablecer</button>
      </div>
    </div>
  );
}

function VectorKey() {
  const field = useStore((s) => s.view.name === 'generador');
  if (!useStore((s) => s.vectors && s.explode < 0.02)) return null;
  if (field) return (
    <ul className="key">
      <li><i style={{ background: COLORS.north }} />Campo magnético hacia fuera</li><li><i style={{ background: COLORS.south }} />Hacia dentro</li>
      <li>Gira a 1.000 rpm, la velocidad de sincronismo. Ralentiza el tiempo 100 veces para verlo.</li>
    </ul>
  );
  return (
    <ul className="key">
      <li><i style={{ background: COLORS.wind }} />Viento: 1 m por cada m/s</li>
      <li><i style={{ background: COLORS.normal }} />Empuje sobre la pala: 1 m por cada 500 N/m</li>
      <li><i style={{ background: COLORS.tangential }} />Fuerza que la hace girar: misma escala</li>
    </ul>
  );
}

function Operate() {
  const { inputs: i, running, timeScale, frame } = useLab(), pitch = (frame?.sample.pitch ?? 0) / DEG;
  return (
    <div className="group motion">
      <div className="sliders">
        <Slider id="viento" label="Viento" value={i.wind} {...LIMITS.wind} step={0.5} unit="m/s" digits={1} onChange={(wind) => setInputs({ wind })} />
        <Slider id="paso" label="Paso de pala" value={i.autoPitch ? pitch : i.pitch} {...LIMITS.pitch} step={0.5} unit="°" digits={1} disabled={i.autoPitch} onChange={(v) => setInputs({ pitch: v })} />
        <Slider id="direccion" label="Dirección del viento" value={i.direction} {...LIMITS.direction} step={1} unit="°" onChange={(direction) => setInputs({ direction })} />
        <Slider id="turbulencia" label="Turbulencia" value={i.turbulence} {...LIMITS.turbulence} step={0.01} unit="" text={`${nf(i.turbulence * 100)} %`} onChange={(turbulence) => setInputs({ turbulence })} />
        <Slider id="perfil" label="Viento según altura" value={i.shear} {...LIMITS.shear} step={0.05} unit="" digits={2} onChange={(shear) => setInputs({ shear })} />
      </div>
      <div className="readouts">
        <button className="toggle" onClick={() => setClock({ running: !running })}>{running ? 'Pausar' : 'Continuar'}</button>
        <button className="toggle" disabled={!running || !!frame?.gusting} onClick={() => command('gust')}>{frame?.gusting ? 'Ráfaga en curso' : 'Lanzar ráfaga'}</button>
        <Toggle on={i.autoPitch} onClick={() => setInputs(i.autoPitch ? { autoPitch: false, pitch: Math.round(pitch * 2) / 2 } : { autoPitch: true })}>Paso automático</Toggle>
        {i.order === 'marcha' && !frame?.sample.trip
          ? <button className="toggle" onClick={() => setInputs({ order: 'paro' })}>Parar</button>
          : <button className="toggle" disabled={!!frame?.sample.trip && !frame.canRearm} onClick={startTurbine}>Arrancar</button>}
        <button className="toggle danger" disabled={frame?.sample.trip === 'emergencia'} onClick={() => setInputs({ order: 'emergencia' })}>Parada de emergencia</button>
        <label className="speed" htmlFor="tiempo">Tiempo
          <select id="tiempo" value={timeScale} onChange={(e) => setClock({ timeScale: +e.target.value })}>
            <option value={20}>20 veces más rápido</option><option value={5}>5 veces más rápido</option><option value={1}>real</option><option value={0.1}>10 veces más lento</option><option value={0.01}>100 veces más lento</option>
          </select>
        </label>
        <p>Simulados <b>{nf(frame?.sample.time ?? 0)} s</b></p>
      </div>
      <VectorKey />
    </div>
  );
}

export function Controls() {
  const [tab, setTab] = useState<'ver' | 'operar' | null>(() => (innerWidth > 900 ? 'operar' : null));
  return (
    <div className="controls" data-tab={tab ?? ''}>
      <div className="tabs">
        <button aria-expanded={tab === 'ver'} onClick={() => setTab(tab === 'ver' ? null : 'ver')}>Inspeccionar</button>
        <button aria-expanded={tab === 'operar'} onClick={() => setTab(tab === 'operar' ? null : 'operar')}>Operar</button>
      </div>
      <Inspect /><Operate />
    </div>
  );
}
