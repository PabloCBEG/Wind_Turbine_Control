import { useState } from 'react';
import type { Alarm, Event } from '../engine/monitor';
import type { Fault, Sample, Status, Trip } from '../engine/simulation';
import { DEG, MONITOR, NREL, RPM, THERMAL } from '../model/turbine';
import { nf, power } from './format';
import { live, setInputs, TREND, useLab } from './lab';
import { BLUE, ORANGE, Plot } from './Plot';
import { record, useProgress } from './progress';
import { STATUS, StatusCard, TRIP } from './Status';

const ALARM: Record<Alarm, string> = {
  aceite: `Aceite de la multiplicadora por encima de ${THERMAL.oil.warning} °C`,
  devanado: `Devanados del generador por encima de ${THERMAL.winding.warning} °C`,
  vibracion: 'Vibración alta en la góndola',
  velocidad: `Rotor por encima del ${nf(MONITOR.speed * 100)} % de su velocidad nominal`,
  orientacion: `La veleta indica más de ${MONITOR.yaw}° de error`,
  produccion: 'Produce menos de lo que corresponde al viento medido',
  paso: 'Una pala no está en el ángulo pedido',
};
const FAULTS: Record<Fault, [name: string, how: string]> = {
  veleta: ['Veleta desviada', 'La veleta indica 25° de más y la góndola se orienta mal. La potencia cae sin que falle ninguna máquina.'],
  multiplicadora: ['Refrigeración de la multiplicadora', 'El aceite apenas se enfría. La temperatura sube durante minutos antes de saltar la protección.'],
  generador: ['Refrigeración del generador', 'Los devanados apenas se enfrían. Con poco viento apenas se nota, porque hay menos pérdidas.'],
  pala: ['Accionamiento de una pala', 'Una pala está bloqueada. Con poco viento no se nota; aparece cuando el control pide girarlas.'],
  red: ['Pérdida de la red', 'Sin red el generador no puede frenar el rotor, que se acelera hasta que las palas lo paran.'],
};
const CAUSES = Object.keys(FAULTS) as Fault[], HIDDEN = CAUSES.filter((f) => f !== 'red');

const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const describe = (e: Event) => (e.kind === 'aviso' ? ALARM[e.code as Alarm] : e.kind === 'fin' ? `Termina: ${ALARM[e.code as Alarm]}` : e.kind === 'parada' ? `Parada. ${TRIP[e.code as Trip]}`
  : e.code === 'parcial' ? 'Generador conectado a la red' : STATUS[e.code as Exclude<Status, 'parada'>][0]);

/** Medida con una barra que muestra su valor frente al límite. */
function Gauge({ label, value, unit, digits = 0, max, warn, id }: { label: string; value: number; unit: string; digits?: number; max?: number; warn?: number; id?: string }) {
  const high = warn !== undefined && value > warn;
  return (
    <div className={high ? 'gauge high' : 'gauge'}>
      <dt>{label}</dt><dd data-testid={id}>{nf(value, digits)} <small>{unit}</small>{high && <em>alto</em>}</dd>
      {max && <div className="bar"><i style={{ width: `${Math.min(100, Math.max(0, (100 * value) / max))}%` }} />{warn && <s style={{ left: `${(100 * warn) / max}%` }} />}</div>}
    </div>
  );
}

function Faults({ connected }: { connected: boolean }) {
  const fault = useLab((l) => l.inputs.fault), [secret, setSecret] = useState(false), [guess, setGuess] = useState<Fault | null>(null);
  const clear = () => { setInputs({ fault: null }); setSecret(false); setGuess(null); };
  const hide = () => { // primero las que aún no se han diagnosticado
    const known = useProgress.getState().faults, left = HIDDEN.filter((f) => !known.includes(f)), from = left.length ? left : HIDDEN;
    setGuess(null); setSecret(true); setInputs({ fault: from[Math.floor(Math.random() * from.length)] });
  };
  const choose = (f: Fault) => { if (guess === null && f === fault) record('faults', f); setGuess(f); };
  const solved = secret && guess === fault;
  return (
    <section className="card">
      <h2>Averías</h2>
      <p>{!fault ? 'Provoca una avería y sigue sus efectos, o pide una oculta y averigua cuál es.' : secret && !solved ? 'Hay una avería oculta. Cambia el viento, mira avisos, medidas y tendencias, y elige la causa.' : FAULTS[fault][1]}</p>
      <div className="toggles">
        {(secret && !solved ? HIDDEN : CAUSES).map((f) => (
          <button key={f} className="toggle" aria-pressed={secret && !solved ? guess === f : fault === f}
            onClick={() => { if (secret && !solved) choose(f); else { setSecret(false); setInputs({ fault: f }); } }}>{FAULTS[f][0]}</button>
        ))}
      </div>
      {secret && guess && <p className={`answer ${solved ? 'ok' : ''}`} role="status">{solved ? 'Correcto: esa era la avería.' : 'No es esa. Sigue observando.'}</p>}
      <div className="toggles">
        {fault ? <button className="toggle primary" onClick={clear}>{secret && !solved ? 'Rendirse y reparar' : 'Reparar'}</button> : <button className="toggle primary" onClick={hide}>Avería oculta</button>}
      </div>
      {!connected && fault === 'red' && <p className="help">Repara la red y después vuelve a arrancar la turbina.</p>}
    </section>
  );
}

export function Room() {
  const frame = useLab((l) => l.frame);
  if (!frame) return <section className="room" aria-label="Sala de control"><p>Arrancando el cálculo…</p></section>;
  const s = frame.sample, g = s.generator, h = live.trend, end = Math.max(TREND, s.time);
  const chart = { x: h.map((p) => p.time / 60), xRange: [(end - TREND) / 60, end / 60] as [number, number], xUnit: 'min', xDigits: 1, sync: 'sala', height: 104 };
  const line = (name: string, f: (p: Sample) => number, color = BLUE) => ({ name, color, values: h.map(f) });
  return (
    <section className="room" aria-label="Sala de control">
      <StatusCard />
      <section className="card">
        <h2>Avisos activos</h2>
        {s.alarms.length ? <ul className="alarms" data-testid="avisos">{s.alarms.map((a) => <li key={a}>{ALARM[a]}</li>)}</ul> : <p data-testid="avisos">Ninguno.</p>}
        <h3>Registro</h3>
        <ol className="log" data-testid="registro">{frame.log.slice(-30).reverse().map((e, i) => <li key={`${frame.log.length - i}`} className={e.kind}><time>{clock(e.time)}</time><span>{describe(e)}</span></li>)}</ol>
      </section>
      <section className="card"><h2>Viento y orientación</h2><dl>
        <Gauge label="Velocidad del viento" value={s.wind} unit="m/s" digits={1} max={30} warn={25} />
        <Gauge label="Dirección del viento" value={s.direction} unit="°" />
        <Gauge label="Orientación de la góndola" value={s.heading} unit="°" />
        <Gauge label="Error según la veleta" value={s.measuredYaw} unit="°" digits={1} />
      </dl></section>
      <section className="card"><h2>Rotor y transmisión</h2><dl>
        <Gauge label="Rotor" value={s.omega / RPM} unit="rpm" digits={1} max={16} warn={NREL.ratedRotorSpeed * MONITOR.speed} />
        <Gauge label="Generador" value={s.generatorSpeed / RPM} unit="rpm" max={1550} warn={NREL.ratedRotorSpeed * NREL.gearRatio * MONITOR.speed} />
        <Gauge label="Paso de pala pedido" value={s.pitch / DEG} unit="°" digits={1} max={90} />
        <Gauge label="Par en el eje lento" value={s.shaftTorque / 1e6} unit="MN·m" digits={2} max={6} />
      </dl></section>
      <section className="card"><h2>Generador y red</h2><dl>
        <Gauge label="Potencia activa" value={g.gridPower / 1e6} unit="MW" digits={2} max={5.5} id="sala-potencia" />
        <Gauge label="Potencia reactiva" value={g.reactive / 1e6} unit="Mvar" digits={2} />
        <Gauge label="Tensión del estátor" value={g.statorVoltage} unit="V" max={1100} />
        <Gauge label="Corriente del estátor" value={g.statorCurrent} unit="A" max={3500} />
      </dl></section>
      <section className="card"><h2>Estado de la máquina</h2><dl>
        <Gauge label="Aceite de la multiplicadora" value={s.oil} unit="°C" max={100} warn={THERMAL.oil.warning} id="aceite" />
        <Gauge label="Devanados del generador" value={s.winding} unit="°C" max={160} warn={THERMAL.winding.warning} />
        <Gauge label="Vibración de la góndola" value={s.vibration} unit="m/s²" digits={2} max={MONITOR.vibration.trip * 1.2} warn={MONITOR.vibration.warning} />
        <div className="gauge"><dt>Producción frente a la esperada</dt><dd>{s.production === null ? '—' : <>{nf(s.production * 100)} <small>%</small></>}</dd></div>
      </dl></section>
      <Faults connected={g.connected} />
      <section className="card trends"><h2>Tendencias, últimos diez minutos</h2><div>
        <Plot {...chart} title="Viento" unit="m/s" yRange={[0, 30]} series={[line('Viento', (p) => p.wind)]} />
        <Plot {...chart} title="Potencia activa" unit="MW" digits={2} yRange={[0, 6]} series={[line('Potencia', (p) => p.electricPower / 1e6)]} />
        <Plot {...chart} title="Temperaturas" unit="°C" digits={0} yRange={[0, 160]} series={[line('Aceite', (p) => p.oil), line('Devanados', (p) => p.winding, ORANGE)]} />
        <Plot {...chart} title="Vibración" unit="m/s²" digits={2} yRange={[0, 1.5]} series={[line('Vibración', (p) => p.vibration)]} />
      </div><p className="help">Eje horizontal: minutos de simulación. Potencia esperada: la de la curva para el viento medido, en medias de un minuto ({power(5e6)} como máximo).</p></section>
    </section>
  );
}
