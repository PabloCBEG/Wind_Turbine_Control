import { BETZ } from '../../engine/aero';
import type { Sample } from '../../engine/simulation';
import { DEG, RPM } from '../../model/turbine';
import { nf, power } from '../format';
import { command, HISTORY, live, useLab } from '../lab';
import { BLUE, Plot } from '../Plot';

const STATUS: Record<Sample['status'], [string, string]> = {
  'sin-produccion': ['Sin producción', 'El rotor gira demasiado despacio para conectar el generador.'],
  conectando: ['Conectando', 'El generador iguala su tensión a la de la red antes de cerrar el interruptor.'],
  parcial: ['Carga parcial', 'El par del generador se ajusta para aprovechar el máximo viento posible.'],
  nominal: ['Potencia nominal', 'Sobra viento: las palas giran sobre su eje para no pasar de 5 MW.'],
  parada: ['Parada de protección', ''],
};
const TRIP = {
  sobrevelocidad: 'El rotor superó 14,5 rpm. Las palas van a bandera y el generador se desconecta.',
  viento: 'El viento medio superó 25 m/s. Las palas van a bandera y el generador se desconecta.',
};

export function Measures() {
  const frame = useLab((s) => s.frame);
  if (!frame) return <p>Arrancando el cálculo…</p>;
  const s = frame.sample, h = live.history, x = h.map((p) => p.time), to = Math.max(HISTORY, s.time);
  const chart = { x, xRange: [to - HISTORY, to] as [number, number], xUnit: 's', xDigits: 1, sync: 'tiempo' };
  const line = (f: (p: Sample) => number) => [{ name: 'valor', color: BLUE, values: h.map(f) }];
  const [name, help] = STATUS[s.status];
  const flow: [string, number, string][] = [
    ['Viento que cruza el rotor', s.windPower, ''],
    ['Captada por el rotor', s.rotorPower, s.cp === null ? '' : `Cp ${nf(s.cp, 3)}`],
    ['Generada', s.electricPower, s.rotorPower > 0 ? 'en bornes, antes del transformador; detalle en Energía' : ''],
  ];
  const values: [string, string, string?][] = [
    ['Velocidad del rotor', `${nf(s.omega / RPM, 2)} rpm`, 'rotor-rpm'],
    ['Velocidad del generador', `${nf(s.generatorSpeed / RPM)} rpm`, 'gen-rpm'],
    ['Paso de pala', `${nf(s.pitch / DEG, 1)}°`],
    ['Velocidad específica (TSR)', s.tsr === null ? '—' : nf(s.tsr, 2)],
    ['Par del viento en el rotor', `${nf(s.torque / 1e6, 2)} MN·m`],
    ['Par del generador', `${nf(s.generatorTorque / 1e3, 1)} kN·m`],
    ['Empuje sobre el rotor', `${nf(s.thrust / 1e3)} kN`],
    ['Flexión en la raíz de una pala', `${nf(s.bending / 1e6, 2)} MN·m`],
  ];
  return (
    <>
      <div className={`status ${s.status}`} data-testid="estado">
        <b>{name}</b><p>{s.trip ? TRIP[s.trip] : help}</p>
        {s.trip && <button className="toggle" disabled={!frame.canRearm} onClick={() => command('rearm')}>{frame.canRearm ? 'Volver a arrancar' : 'Esperando a que baje el viento y pare el rotor'}</button>}
      </div>
      <h3>De viento a electricidad</h3>
      <ul className="flow">
        {flow.map(([label, w, note]) => (
          <li key={label}>
            <span>{label}</span><b>{power(w)}</b>
            <div><i style={{ width: `${s.windPower > 0 ? Math.min(100, Math.max(0, (100 * w) / s.windPower)) : 0}%` }} /></div>
            {note && <small>{note}</small>}
          </li>
        ))}
      </ul>
      <p className="help">El límite de Betz impide captar más del {nf(BETZ * 100, 1)} % de forma sostenida. Si el rotor acelera o frena, la potencia generada no coincide con la captada: la diferencia es energía de giro.</p>
      <dl className="values">{values.map(([k, v, id]) => <div key={k}><dt>{k}</dt><dd data-testid={id}>{v}</dd></div>)}</dl>
      <Plot {...chart} title="Viento" unit="m/s" series={line((p) => p.wind)} yRange={[0, Math.max(15, ...h.map((p) => p.wind * 1.1))]} />
      <Plot {...chart} title="Velocidad del rotor" unit="rpm" digits={2} series={line((p) => p.omega / RPM)} yRange={[0, 16]} />
      <Plot {...chart} title="Paso de pala" unit="°" series={line((p) => p.pitch / DEG)} yRange={[0, Math.max(25, ...h.map((p) => (p.pitch / DEG) * 1.1))]} />
      <Plot {...chart} title="Potencia generada" unit="MW" digits={2} series={line((p) => p.electricPower / 1e6)} yRange={[0, 6]} />
      <p className="help">Eje horizontal: segundos de simulación.</p>
    </>
  );
}
