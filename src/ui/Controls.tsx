import { useState, type ReactNode } from 'react';
import { shaftSpeeds } from '../engine/kinematics';
import { LIMITS, NREL } from '../model/turbine';
import { useStore } from './store';

const nf = (v: number, d = 0) => v.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });

function Slider({ id, label, value, min, max, step, unit, digits = 0, onChange }: {
  id: string; label: string; value: number; min: number; max: number; step: number; unit: string; digits?: number; onChange: (v: number) => void;
}) {
  return (
    <div className="slider">
      <label htmlFor={id}>{label}</label><output htmlFor={id}>{nf(value, digits)} {unit}</output>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} />
    </div>
  );
}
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
        <button className="toggle plain" onClick={s.reset}>Restablecer</button>
      </div>
    </div>
  );
}

function Motion() {
  const s = useStore(), v = shaftSpeeds(s.rpm);
  return (
    <div className="group motion">
      <div className="sliders">
        <Slider id="rpm" label="Velocidad del rotor" value={s.rpm} {...LIMITS.rotorRpm} step={0.1} unit="rpm" digits={1} onChange={(rpm) => s.set({ rpm })} />
        <Slider id="paso" label="Paso de pala" value={s.pitch} {...LIMITS.pitch} step={1} unit="°" onChange={(pitch) => s.set({ pitch })} />
        <Slider id="orientacion" label="Orientación" value={s.yaw} {...LIMITS.yaw} step={1} unit="°" onChange={(yaw) => s.set({ yaw })} />
      </div>
      <div className="readouts">
        <button className="toggle" aria-pressed={s.running} onClick={() => s.set({ running: !s.running })}>{s.running ? 'Pausar' : 'Girar'}</button>
        <button className="toggle" onClick={() => s.set({ rpm: NREL.ratedRotorSpeed })}>Nominal</button>
        <label className="speed" htmlFor="tiempo">Tiempo
          <select id="tiempo" value={s.timeScale} onChange={(e) => s.set({ timeScale: +e.target.value })}>
            <option value={1}>real</option><option value={0.1}>10 veces más lento</option><option value={0.01}>100 veces más lento</option>
          </select>
        </label>
        <p>Generador <b data-testid="gen-rpm">{nf(v.generator)} rpm</b></p>
      </div>
      <p className="note">Movimiento impuesto por ti: esta versión todavía no calcula viento, fuerzas ni potencia.</p>
    </div>
  );
}

export function Controls() {
  const [tab, setTab] = useState<'ver' | 'mover' | null>(() => (innerWidth > 900 ? 'mover' : null));
  return (
    <div className="controls" data-tab={tab ?? ''}>
      <div className="tabs">
        <button aria-expanded={tab === 'ver'} onClick={() => setTab(tab === 'ver' ? null : 'ver')}>Inspeccionar</button>
        <button aria-expanded={tab === 'mover'} onClick={() => setTab(tab === 'mover' ? null : 'mover')}>Mover</button>
      </div>
      <Inspect /><Motion />
    </div>
  );
}
