import { NREL_TUNING } from '../../engine/control';
import type { Sample } from '../../engine/simulation';
import { CONTROL, DEG, LIMITS, NREL, RPM, YAW } from '../../model/turbine';
import { nf } from '../format';
import { HISTORY, live, setInputs, useLab } from '../lab';
import { BLUE, ORANGE, Plot } from '../Plot';
import { Slider } from '../Slider';
import { StatusCard } from '../Status';

/** Vista desde arriba: el viento llega por la izquierda con dirección 0° y los ángulos crecen en sentido horario. */
function Compass({ s }: { s: Sample }) {
  return (
    <svg className="foil compass" viewBox="-84 -78 168 156" role="img" aria-label={`Vista desde arriba: viento a ${nf(s.direction)}° y góndola a ${nf(s.heading)}°`}>
      <circle r={44} fill="none" stroke="#cfd8dc" />
      <g transform={`rotate(${s.direction})`} stroke="#00806b" fill="#00806b" strokeWidth={2}>{[-22, 0, 22].map((y) => <g key={y}><path d={`M-76 ${y}H-58`} /><path d={`M-49 ${y}l-9 -4v8z`} stroke="none" /></g>)}</g>
      <g transform={`rotate(${s.heading})`} fill="currentColor"><rect x={-12} y={-7} width={38} height={14} rx={2} /><rect x={-19} y={-38} width={4} height={76} rx={2} /><rect x={-17} y={-2} width={6} height={4} /></g>
      <circle r={3.5} fill="#fff" />
    </svg>
  );
}

export function ControlPanel() {
  const frame = useLab((l) => l.frame), i = useLab((l) => l.inputs);
  if (!frame) return <p>Arrancando el cálculo…</p>;
  const s = frame.sample, h = live.history, to = Math.max(HISTORY, s.time), error = s.heading - s.direction;
  const chart = { x: h.map((p) => p.time), xRange: [to - HISTORY, to] as [number, number], xUnit: 's', xDigits: 1, sync: 'control' };
  const tuned = (Object.keys(NREL_TUNING) as (keyof typeof NREL_TUNING)[]).some((k) => i[k] !== NREL_TUNING[k]);
  return (
    <>
      <StatusCard />
      <h3>Velocidad del rotor: lazo de paso</h3>
      <p className="help">Mide la velocidad, la compara con {nf(NREL.ratedRotorSpeed, 1)} rpm y corrige el ángulo de las palas. Solo actúa cuando sobra viento, por encima de unos 11,4 m/s.</p>
      <Plot {...chart} title="Velocidad del rotor" unit="rpm" digits={2} yRange={[8, 16]} series={[
        { name: 'Medida', color: BLUE, values: h.map((p) => p.omega / RPM) }, { name: 'Consigna', color: '#52646d', dash: true, values: h.map(() => NREL.ratedRotorSpeed) }]} />
      <Plot {...chart} title="Paso de pala" unit="°" yRange={[0, Math.max(25, ...h.map((p) => (p.pitch / DEG) * 1.1))]} series={[{ name: 'Paso', color: BLUE, values: h.map((p) => p.pitch / DEG) }]} />
      <Slider id="kp" label="Proporcional, Kp" value={i.kp} {...LIMITS.kp} step={0.1} unit="" text={`${nf(i.kp * CONTROL.pitchKp, 4)} s (${nf(i.kp, 1)} × NREL)`} onChange={(kp) => setInputs({ kp })} />
      <Slider id="ki" label="Integral, Ki" value={i.ki} {...LIMITS.ki} step={0.1} unit="" text={`${nf(i.ki * CONTROL.pitchKi, 4)} (${nf(i.ki, 1)} × NREL)`} onChange={(ki) => setInputs({ ki })} />
      <Slider id="kd" label="Derivada, Kd" value={i.kd} {...LIMITS.kd} step={0.005} unit="s²" digits={3} onChange={(kd) => setInputs({ kd })} />
      <p className="help">Kp responde al error de ahora; Ki, al acumulado, y elimina el que quede; Kd, a lo rápido que cambia. NREL no usa Kd. Lanza una ráfaga para ver el efecto.</p>
      <h3>Aprovechar el viento: lazo de par</h3>
      <Slider id="ganancia-par" label="Ganancia del par" value={i.torqueGain} {...LIMITS.torqueGain} step={0.05} unit="× NREL" digits={2} onChange={(torqueGain) => setInputs({ torqueGain })} />
      <p className="help">Con poco viento, el par crece con el cuadrado de la velocidad para mantener el máximo Cp. Ahora: Cp {s.cp === null ? '—' : nf(s.cp, 3)}, TSR {s.tsr === null ? '—' : nf(s.tsr, 2)}.</p>
      {tuned && <button className="toggle" onClick={() => setInputs(NREL_TUNING)}>Volver a los valores de NREL</button>}
      <h3>Orientación al viento</h3>
      <Compass s={s} />
      <div className="toggles"><button className="toggle" aria-pressed={i.autoYaw} onClick={() => setInputs(i.autoYaw ? { autoYaw: false, yaw: Math.round(s.heading) } : { autoYaw: true })}>Orientación automática</button></div>
      <Slider id="orientacion" label="Orientación pedida" value={i.autoYaw ? s.heading : i.yaw} {...LIMITS.yaw} step={1} unit="°" disabled={i.autoYaw} onChange={(yaw) => setInputs({ yaw })} />
      <dl className="values">
        <div><dt>Error de orientación</dt><dd data-testid="error-yaw">{nf(error, 1)}°</dd></div>
        <div><dt>Motores</dt><dd data-testid="motores">{s.yawing === 0 ? 'parados' : `girando a ${nf(YAW.rate, 1)}°/s`}</dd></div>
      </dl>
      <Plot {...chart} title="Orientación" unit="°" digits={0} yRange={[-60, 60]} series={[
        { name: 'Góndola', color: BLUE, values: h.map((p) => p.heading) }, { name: 'Viento', color: ORANGE, values: h.map((p) => p.direction) }]} />
      <p className="help">En automático los motores arrancan si el error medio pasa de {YAW.start}°. Así no se desgastan siguiendo cada cambio del viento. Eje horizontal de las gráficas: segundos de simulación.</p>
    </>
  );
}
