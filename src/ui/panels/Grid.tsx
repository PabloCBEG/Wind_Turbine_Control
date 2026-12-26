import type { ReactNode } from 'react';
import type { Scope } from '../../engine/electrical';
import { LIMITS, POWER_ELECTRONICS, TRANSFORMER } from '../../model/turbine';
import { nf, power } from '../format';
import { HISTORY, live, setInputs, useLab } from '../lab';
import { BLUE, ORANGE, Plot } from '../Plot';
import { Slider } from '../Slider';

const PHASES = [BLUE, ORANGE, '#00936f'], WINDOW = 80; // ms
const mvar = (q: number) => `${nf(q / 1e6, 2)} Mvar`;

/** Como el disparo de un osciloscopio: la imagen empieza siempre en el mismo punto de la tensión de la fase A. */
function trigger(s: Scope): Scope | null {
  const v = s.voltage[0], i = v.findIndex((y, k) => k > 0 && v[k - 1] <= 0 && y > 0);
  if (i < 1 || s.t.length < WINDOW + i) return null;
  const t0 = s.t[i] - (v[i] / (v[i] - v[i - 1])) * (s.t[i] - s.t[i - 1]), cut = (a: number[]) => a.slice(i);
  return { t: cut(s.t).map((t) => t - t0), voltage: s.voltage.map(cut), stator: s.stator.map(cut), rotor: s.rotor.map(cut), dc: cut(s.dc) };
}

/** Flecha de potencia sobre una línea del esquema: apunta hacia donde va la energía. */
function Flow({ x, y, watts, label }: { x: number; y: number; watts: number; label: string }) {
  const on = Math.abs(watts) > 1e3;
  return (
    <g>
      {on && <path d={watts > 0 ? 'M-6 -5 L5 0 L-6 5Z' : 'M6 -5 L-5 0 L6 5Z'} transform={`translate(${x} ${y})`} fill={BLUE} />}
      <text x={x} y={y - 22} textAnchor="middle" className="soft">{label}</text>
      <text x={x} y={y - 9} textAnchor="middle">{power(Math.abs(watts))}</text>
    </g>
  );
}
const Box = ({ x, y, w, children }: { x: number; y: number; w: number; children: ReactNode }) => (
  <g><rect x={x - w / 2} y={y - 15} width={w} height={30} rx={3} fill="#fff" stroke="currentColor" /><text x={x} y={y + 4} textAnchor="middle">{children}</text></g>
);

export function GridPanel() {
  const frame = useLab((l) => l.frame), reactive = useLab((l) => l.inputs.reactive);
  if (!frame) return <p>Arrancando el cálculo…</p>;
  const s = frame.sample, g = s.generator, on = g.breaker === 'cerrado', scope = g.breaker === 'abierto' ? null : trigger(frame.scope);
  const apparent = Math.hypot(g.gridPower, g.reactive);
  const h = live.history, to = Math.max(HISTORY, s.time);
  const [title, help] = {
    abierto: ['Desconectado de la red', s.trip ? 'La protección ha abierto el interruptor.' : 'El rotor gira demasiado despacio. Se conectará al llegar a 6,9 rpm.'],
    magnetizando: ['Sincronizando', `El convertidor crea en el estátor una tensión igual a la de la red. Diferencia: ${nf((g.syncError ?? 1) * 100)} %. El interruptor se cierra por debajo del ${nf(POWER_ELECTRONICS.syncTolerance * 100)} %.`],
    cerrado: ['Conectado a la red', 'El estátor está unido a la red de 50 Hz; el rotor, a través del convertidor.'],
  }[g.breaker];
  const waves = (name: string, unit: string, rows: number[][], k: number) => {
    const max = Math.max(...rows.flat().map((v) => Math.abs(v / k)), 0.01) * 1.1;
    return <Plot title={name} unit={unit} digits={2} height={104} x={scope!.t} xUnit="ms" xRange={[0, WINDOW]} yRange={[-max, max]} sync="ondas"
      series={rows.map((r, i) => ({ name: 'ABC'[i], color: PHASES[i], values: r.map((v) => v / k) }))} />;
  };
  return (
    <>
      <div className={`status ${on ? '' : 'sin-produccion'}`} data-testid="red-estado"><b>{title}</b><p>{help}</p></div>
      <svg className="foil grid" viewBox="0 0 366 168" role="img" aria-label="Esquema eléctrico: generador, interruptor, convertidor, transformador y red">
        <g fill="none" stroke="currentColor" strokeWidth={1.5}>
          <path d="M44 62H128M154 62H240M44 94V134H240V62H262M292 62H352" />
          <path d={on ? 'M128 62H154' : 'M128 62L152 48'} stroke={on ? 'currentColor' : ORANGE} strokeWidth={2.5} />
          <circle cx={270} cy={62} r={10} fill="#fff" /><circle cx={282} cy={62} r={10} fillOpacity={0} />
          <path d="M352 44V80" strokeWidth={4} />
        </g>
        <circle cx={44} cy={78} r={21} fill="#fff" stroke="currentColor" /><circle cx={44} cy={78} r={13} fill="none" stroke="currentColor" />
        <text x={44} y={82} textAnchor="middle">G</text>
        <circle cx={128} cy={62} r={2.5} fill="currentColor" /><circle cx={154} cy={62} r={2.5} fill="currentColor" /><circle cx={240} cy={62} r={3} fill="currentColor" />
        <Flow x={92} y={62} watts={g.statorPower} label="Estátor" />
        <text x={141} y={80} textAnchor="middle" className="soft">Interruptor</text>
        <Box x={92} y={134} w={48}>CA/CC</Box><Box x={196} y={134} w={48}>CC/CA</Box>
        <text x={144} y={128} textAnchor="middle">{nf(g.dcVoltage)} V</text><text x={144} y={150} textAnchor="middle" className="soft">bus</text>
        <path d={g.gridSidePower > 0 ? 'M-5 6 L0 -5 L5 6Z' : 'M-5 -6 L0 5 L5 -6Z'} transform="translate(240 104)" fill={Math.abs(g.gridSidePower) > 1e3 ? BLUE : 'none'} />
        <text x={250} y={108} className="soft">Rotor</text><text x={250} y={121}>{power(Math.abs(g.gridSidePower))}</text>
        <Flow x={322} y={62} watts={s.exportPower} label="A la red" />
        <text x={300} y={84} textAnchor="middle" className="soft">{nf(TRANSFORMER.highVoltage / 1e3)} kV</text>
      </svg>
      <Slider id="reactiva" label="Potencia reactiva pedida" value={reactive} {...LIMITS.reactive} step={0.1} unit="Mvar" digits={1} onChange={(v) => setInputs({ reactive: v })} />
      <p className="help">{reactive === 0 ? 'La potencia reactiva va y viene entre la turbina y la red sin hacer trabajo. Sirve para regular la tensión de la red.'
        : reactive > 0 ? 'Valor positivo: la turbina entrega reactiva, lo que ayuda a subir la tensión de la red.' : 'Valor negativo: la turbina absorbe reactiva, lo que ayuda a bajar la tensión de la red.'}</p>
      {g.reactiveLimited && <p className="answer" role="status" data-testid="limite">El generador ha llegado a su corriente máxima. Se da prioridad a la potencia activa y se recorta la reactiva.</p>}
      <dl className="values">
        <div><dt>Potencia activa</dt><dd>{power(g.gridPower)}</dd></div>
        <div><dt>Potencia reactiva</dt><dd data-testid="q">{mvar(g.reactive)}</dd></div>
        <div><dt>Potencia aparente</dt><dd>{nf(apparent / 1e6, 2)} MVA</dd></div>
        <div><dt>Factor de potencia</dt><dd data-testid="fp">{on && apparent > 1e4 ? nf(Math.abs(g.gridPower) / apparent, 3) : '—'}</dd></div>
        <div><dt>Corriente del estátor</dt><dd>{nf(g.statorCurrent)} A</dd></div>
        <div><dt>Corriente del rotor</dt><dd>{nf(g.rotorCurrent)} A</dd></div>
      </dl>
      <p className="help">Medidas en bornes del generador, antes del transformador. Tras él llegan a la red {power(s.exportPower)} y {mvar(s.exportReactive)}: el transformador consume reactiva.</p>
      <h3>Osciloscopio</h3>
      {scope ? (
        <>
          {waves('Tensión de red, por fase', 'V', scope.voltage, 1)}
          {on && waves('Corriente del estátor', 'kA', scope.stator, 1000)}
          {waves('Corriente del rotor', 'kA', scope.rotor, 1000)}
          <p className="help">Eje horizontal: milisegundos. En la red cada ciclo dura 20 ms; en el rotor la frecuencia es ahora de {nf(Math.abs(g.slip) * 50, 1)} Hz.</p>
        </>
      ) : <p>{g.breaker === 'abierto' ? 'Con el generador desconectado no circula corriente.' : 'Tomando las primeras muestras…'}</p>}
      <Plot title="Tensión del bus de continua" unit="V" digits={0} x={h.map((p) => p.time)} xUnit="s" xDigits={1} xRange={[to - HISTORY, to]} yRange={[1400, 1600]} series={[{ name: 'bus', color: BLUE, values: h.map((p) => p.generator.dcVoltage) }]} />
      <p className="help">Eje horizontal: segundos de simulación. Los parámetros del convertidor y del transformador son supuestos típicos. No se dibuja la conmutación de los transistores.</p>
    </>
  );
}
