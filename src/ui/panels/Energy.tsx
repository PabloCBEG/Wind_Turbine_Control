import { DEG } from '../../model/turbine';
import { Year } from './Year';
import { nf, power } from '../format';
import { useLab } from '../lab';
import { idleReason } from '../Status';
import { useStore, type View } from '../store';

const C = { flow: '#257de0', loss: '#f47230', stored: '#7d8f97', rotor: '#00b894' };

export function EnergyPanel() {
  const s = useLab((l) => l.frame?.sample);
  if (!s) return <p>Arrancando el cálculo…</p>;
  const g = s.generator, l = g.losses, go = (v: View) => useStore.getState().goTo(v);
  if (!g.connected) return <p>El generador está desconectado: no hay energía que repartir. {idleReason(s)}</p>;
  // Lo que no llega al generador ni se pierde está acelerando el rotor o retorciendo el eje.
  const stored = s.rotorPower - s.gearboxLoss - g.mechanical;
  const losses: [string, number, View][] = [
    ['Multiplicadora', s.gearboxLoss, 'multiplicadora'], ['Ventilación y rozamiento del generador', l.windage, 'generador'],
    ['Cobre de los devanados', l.statorCopper + l.rotorCopper, 'generador'], ['Hierro del estátor', l.iron, 'generador'], ['Convertidor', l.converter, 'base'], ['Transformador', s.transformerLoss, 'base'],
  ];
  const full = Math.max(s.rotorPower, s.rotorPower - stored, 1), pct = (w: number) => `${Math.min(100, Math.max(0, (100 * w) / full))}%`;
  let left = s.rotorPower - stored;
  const rows = losses.map(([name, w, view]) => { left -= w; return { name, w, view, from: left }; });
  const direct = g.rotorPower >= 0;
  return (
    <>
      <h3>De la pala a la red</h3>
      <ul className="fall">
        <li className="total"><button onClick={() => go('rotor')}><span>Captada por el rotor</span><b>{power(s.rotorPower)}</b><div><i style={{ left: 0, width: pct(s.rotorPower), background: C.flow }} /></div></button></li>
        {Math.abs(stored) > 0.01 * full && (
          <li><button onClick={() => go('rotor')}><span>{stored > 0 ? 'Acelera el rotor' : 'Cede el rotor al frenar'}</span><b>{power(Math.abs(stored))}</b><div><i style={{ left: pct(Math.min(s.rotorPower, s.rotorPower - stored)), width: pct(Math.abs(stored)), background: C.stored }} /></div></button></li>
        )}
        {rows.map((r) => <li key={r.name}><button onClick={() => go(r.view)}><span>{r.name}</span><b>−{power(r.w)}</b><div><i style={{ left: pct(r.from), width: pct(r.w), background: C.loss }} /></div></button></li>)}
        <li className="total"><button onClick={() => go('base')}><span>Entregada a la red</span><b data-testid="red">{power(s.exportPower)}</b><div><i style={{ left: 0, width: pct(s.exportPower), background: C.flow }} /></div></button></li>
      </ul>
      <p className="help">Pulsa una línea para acercarte a la parte de la turbina donde ocurre.</p>
      <h3>Los dos caminos del generador</h3>
      <ul className="fall">
        <li><button onClick={() => go('generador')}><span>Por el estátor, directa al transformador</span><b>{power(g.statorPower)}</b><div><i style={{ left: 0, width: pct(g.statorPower), background: C.flow }} /></div></button></li>
        <li><button onClick={() => go('base')}><span>{direct ? 'Por el rotor y el convertidor' : 'El rotor la toma de la red'}</span><b>{direct ? '' : '−'}{power(Math.abs(g.rotorPower))}</b><div><i style={{ left: 0, width: pct(Math.abs(g.rotorPower)), background: C.rotor }} /></div></button></li>
      </ul>
      <p className="help" data-testid="deslizamiento">{direct
        ? `El rotor gira un ${nf(-g.slip * 100, 1)} % más rápido que el campo magnético, así que también entrega potencia.`
        : `El rotor gira un ${nf(g.slip * 100, 1)} % más despacio que el campo magnético: hay que alimentarlo para que el estátor genere a 50 Hz.`}</p>
      <dl className="values">
        <div><dt>Deslizamiento</dt><dd>{nf(g.slip * 100, 1)} %</dd></div>
        <div><dt>Frecuencia en el rotor</dt><dd>{nf(g.rotorFrequency, 1)} Hz</dd></div>
        <div><dt>Corriente del estátor</dt><dd>{nf(g.statorCurrent)} A</dd></div>
        <div><dt>Corriente del rotor</dt><dd>{nf(g.rotorCurrent)} A</dd></div>
        <div><dt>Tensión del estátor</dt><dd>{nf(g.statorVoltage)} V</dd></div>
        <div><dt>Tensión del rotor</dt><dd>{nf(g.rotorVoltage)} V</dd></div>
        <div><dt>Par en el eje lento</dt><dd>{nf(s.shaftTorque / 1e6, 2)} MN·m</dd></div>
        <div><dt>Torsión del eje lento</dt><dd>{nf(s.twist / DEG, 3)}°</dd></div>
      </dl>
      <p className="help">Las impedancias y tensiones del generador son supuestos típicos: NREL solo publica el rendimiento total. Corrientes por fase y tensiones entre fases, en valor eficaz.</p>
      <h3>La energía de un año</h3>
      <Year />
    </>
  );
}
