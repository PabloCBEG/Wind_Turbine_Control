import { useMemo, useState } from 'react';
import { annual, below, HOURS } from '../../engine/annual';
import { combine, equivalentLoad, lifeFactor, WOHLER } from '../../engine/fatigue';
import { bestAge, evaluate, type Strategy, type Upkeep } from '../../engine/maintenance';
import { near, spectrum } from '../../engine/spectrum';
import { flapFrequency } from '../../engine/structure';
import { TOWER_FREQUENCY } from '../../engine/tower';
import { CONTROL } from '../../model/turbine';
import { nf } from '../format';
import { live, runCurve, runExperiment, setInputs, useLab } from '../lab';
import { BLUE, ORANGE, Plot } from '../Plot';
import { Slider } from '../Slider';
import { summarize } from '../../engine/experiment';
import { CHANGE_AT, type Scenario } from '../../engine/protocol';

export function Life() {
  return <><h3>Ritmos de vibración</h3><Rhythms /><h3>Fatiga en el último minuto</h3><Damage /><h3>Menos carga o más energía</h3><Optimize /><h3>Cuándo cambiar una pieza</h3><Maintenance /></>;
}

/** Se recalcula una vez por segundo simulado: un espectro no cambia más deprisa. */
function useHistory() {
  const second = useLab((s) => Math.floor(s.frame?.sample.time ?? 0));
  return { second, history: live.history };
}
function Rhythms() {
  const { second, history } = useHistory(), omega = useLab((s) => s.frame?.sample.omega ?? 0), turn = omega / (2 * Math.PI);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const [tower, blade] = useMemo(() => [spectrum(history.map((s) => s.acceleration * 100), 0.1, 1.5), spectrum(history.map((s) => s.tipDeflection), 0.1, 1.5)], [second]);
  const rows: [string, number][] = [['Una vez por vuelta', turn], ['Tres veces por vuelta', 3 * turn], ['Propio de la torre', TOWER_FREQUENCY], ['Propio de la pala', flapFrequency(omega)]];
  return (
    <>
      <p>Toda vibración es una suma de ritmos. Separarlos ayuda a saber de dónde viene cada uno: es como se vigilan las máquinas.</p>
      {tower.frequency.length === 0 || history.length < 300 ? <p>Reuniendo medio minuto de datos…</p> : (
        <>
          <Plot title="Aceleración de la góndola" unit="cm/s²" digits={2} rest={`máxima: ${nf(Math.max(...tower.amplitude), 2)} cm/s²`} height={110} x={tower.frequency} xUnit="Hz" xDigits={2} xRange={[0, 1.5]} yRange={[0, Math.max(1, ...tower.amplitude) * 1.1]} sync="espectro" series={[{ name: 'Góndola', color: BLUE, values: tower.amplitude }]} />
          <Plot title="Desplazamiento de la punta de pala" unit="m" digits={3} rest={`máxima: ${nf(Math.max(...blade.amplitude), 2)} m`} height={110} x={blade.frequency} xUnit="Hz" xDigits={2} xRange={[0, 1.5]} yRange={[0, Math.max(0.1, ...blade.amplitude) * 1.1]} sync="espectro" series={[{ name: 'Punta', color: BLUE, values: blade.amplitude }]} />
          <table data-testid="ritmos">
            <thead><tr><th>Ritmo</th><th>Frecuencia</th><th>Góndola, cm/s²</th><th>Punta, m</th></tr></thead>
            <tbody>{rows.map(([name, f]) => <tr key={name}><td>{name}</td><td>{nf(f, 2)} Hz</td><td>{nf(near(tower, f), 2)}</td><td>{nf(near(blade, f), 2)}</td></tr>)}</tbody>
          </table>
        </>
      )}
      <p className="help">Eje horizontal: frecuencia, Hz. Se analiza el último minuto simulado, así que tras un cambio hay que esperar.</p>
    </>
  );
}

function Damage() {
  const { second, history } = useHistory();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const [blade, tower] = useMemo(() => { const t = history.length / 10; return [equivalentLoad(history.map((s) => s.bending), t, WOHLER.blade), equivalentLoad(history.map((s) => s.towerStress), t, WOHLER.tower)]; }, [second]);
  return (
    <>
      <p>Cada ciclo de carga gasta un poco el material. La carga equivalente resume muchos ciclos distintos en uno solo que, repetido cada segundo, dañaría lo mismo.</p>
      <dl className="values" data-testid="fatiga">
        <div><dt>Raíz de una pala</dt><dd>{nf(blade / 1e6, 2)} MN·m</dd></div>
        <div><dt>Base de la torre</dt><dd>{nf(tower / 1e6, 1)} MPa</dd></div>
      </dl>
      <p className="help">El daño crece con la carga elevada a {WOHLER.blade} en la fibra de vidrio y a {WOHLER.tower} en el acero soldado: un 10 % más de carga acorta la vida de la pala a {nf(100 * lifeFactor(1, 1.1, WOHLER.blade))} de cada 100 partes. No incluye el peso de la pala, que añade un ciclo por vuelta en la otra dirección.</p>
    </>
  );
}

/** A 17 m/s ningún recorte de la lista llega a actuar: ese caso se simula una vez y sirve para todos. */
const TRIMS = [0, 0.05, 0.1, 0.15, 0.2], WINDS: [wind: number, from: number, to: number][] = [[9, 7, 10.5], [12, 10.5, 14], [17, 14, 25]], CASE = 180;
interface Point { shaving: number; energy: number; blade: number; tower: number; tip: number }
function Optimize() {
  const shaving = useLab((s) => s.inputs.shaving), site = useLab((s) => s.site), [busy, setBusy] = useState<number | null>(null);
  const [data, setData] = useState<{ points: Point[]; mean: number } | null>(null);
  const run = async () => {
    setBusy(0);
    const scenarios: Scenario[] = [...TRIMS.flatMap((t) => WINDS.slice(0, 2).map(([wind]) => [wind, t])), [WINDS[2][0], 0]].map(([wind, t]) => ({ name: '', start: { wind, turbulence: 0.14, shaving: t }, change: {}, duration: CHANGE_AT + CASE }));
    const curves: Awaited<ReturnType<typeof runCurve>>[] = [];
    for (const t of TRIMS) { curves.push(await runCurve({ shaving: t })); setBusy((0.2 * curves.length) / TRIMS.length); }
    const runs = (await runExperiment(scenarios, (p) => setBusy(0.2 + 0.8 * p))).map(summarize);
    const all = TRIMS.map((t, i) => {
      const cases = [runs[2 * i], runs[2 * i + 1], runs.at(-1)!], mix = (f: (s: (typeof cases)[number]) => number, m: number) => combine(cases.map((c, k) => ({ load: f(c), hours: (below(WINDS[k][2], site) - below(WINDS[k][1], site)) * HOURS })), m);
      return { shaving: t, energy: annual(curves[i], site, CONTROL.ratedPower).net, blade: mix((c) => c.bladeFatigue, WOHLER.blade), tower: mix((c) => c.towerFatigue, WOHLER.tower), tip: Math.max(...cases.map((c) => c.tipMax)) };
    });
    setData({ points: all, mean: site.mean }); setBusy(null);
  };
  const base = data?.points[0], change = (v: number, b: number) => `${v === b ? '' : v > b ? '+' : '−'}${nf(Math.abs(100 * (v / b - 1)), 1)} %`;
  return (
    <>
      <p>Las palas sufren más cerca de {nf(11.4, 1)} m/s. Si el control las gira un poco antes de lo necesario, el empuje baja, pero también la energía. No hay un valor perfecto: depende de cuánto valga cada cosa.</p>
      <Slider id="recorte" label="Recorte del empuje máximo" min={0} max={0.25} step={0.01} value={shaving} unit="" text={`${nf(shaving * 100)} %`} onChange={(v) => setInputs({ shaving: v })} />
      <button className="toggle primary" disabled={busy !== null} onClick={() => void run()}>{busy === null ? 'Comparar cinco recortes' : `Calculando, ${nf(busy * 100)} %`}</button>
      <p className="help">Simula cada recorte con turbulencia del 14 % a {WINDS.map(([w]) => w).join(', ').replace(/, (\d+)$/, ' y $1')} m/s, {CASE / 60} minutos por caso, y los pondera con las horas de un lugar de {nf(site.mean, 1)} m/s de media. Tarda entre uno y dos minutos.</p>
      {data && base && (
        <table data-testid="recortes">
          <thead><tr><th>Recorte</th><th>Energía anual</th><th>Fatiga de pala</th><th>Fatiga de torre</th><th>Punta, máx.</th></tr></thead>
          <tbody>{data.points.map((p) => <tr key={p.shaving}><td><button className="link" onClick={() => setInputs({ shaving: p.shaving })}>{nf(p.shaving * 100)} %</button></td><td>{p === base ? `${nf(p.energy / 3.6e12, 1)} GWh` : change(p.energy, base.energy)}</td><td>{p === base ? `${nf(p.blade / 1e6, 2)} MN·m` : change(p.blade, base.blade)}</td><td>{p === base ? `${nf(p.tower / 1e6, 1)} MPa` : change(p.tower, base.tower)}</td><td>{nf(p.tip, 1)} m</td></tr>)}</tbody>
        </table>
      )}
      {data && <p className="help">Calculado para {nf(data.mean, 1)} m/s de media. Pulsa un recorte para aplicarlo a la turbina. Todos usan la misma racha de turbulencia; con otra, las diferencias de fatiga cambiarían unos puntos.</p>}
    </>
  );
}

const NAMES: Record<Strategy, string> = { averia: 'Esperar a que rompa', edad: 'Cambiar a una edad fija', estado: 'Vigilar y cambiar a tiempo' };
const euros = (v: number) => `${nf(v / 1e3, 1)} mil €`;
function Maintenance() {
  const upkeep = useLab((s) => s.upkeep), curve = useLab((s) => s.curve), site = useLab((s) => s.site);
  const power = useMemo(() => (curve ? annual(curve, site, CONTROL.ratedPower).capacity * CONTROL.ratedPower : null), [curve, site]);
  const set = (p: Partial<typeof upkeep>) => useLab.setState({ upkeep: { ...upkeep, ...p } });
  const u: Upkeep | null = power === null ? null : { ...upkeep, power };
  const ages = Array.from({ length: 59 }, (_, i) => 1 + i / 2), best = useMemo(() => u && bestAge(u), [upkeep, power]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <p>Una multiplicadora se desgasta y un día falla. Compara tres maneras de tratarla. El coste incluye la pieza y la energía que se deja de vender durante la parada. Esperar aprovecha toda la vida de la pieza, la edad fija evita sorpresas pero tira piezas que aún servían, y vigilar depende de detectar el desgaste a tiempo.</p>
      <Slider id="vida" label="Vida media" min={5} max={30} step={1} value={upkeep.life} unit="años" onChange={(life) => set({ life })} />
      <Slider id="desgaste" label="Desgaste, factor de forma" min={1} max={6} step={0.5} value={upkeep.wear} unit="" digits={1} onChange={(wear) => set({ wear })} />
      <Slider id="edad" label="Edad de cambio" min={1} max={30} step={0.5} value={upkeep.age} unit="años" digits={1} onChange={(age) => set({ age })} />
      <Slider id="deteccion" label="Averías que detecta la vigilancia" min={0} max={0.95} step={0.05} value={upkeep.detection} unit="" text={`${nf(upkeep.detection * 100)} %`} onChange={(detection) => set({ detection })} />
      {!u || best === null ? <p>Calculando la curva de potencia…</p> : (
        <>
          <table data-testid="estrategias">
            <thead><tr><th>Estrategia</th><th>Coste al año</th><th>Sorpresas cada 10 años</th><th>Disponible</th></tr></thead>
            <tbody>{(Object.keys(NAMES) as Strategy[]).map((k) => { const o = evaluate(k, u); return <tr key={k}><td>{NAMES[k]}</td><td>{euros(o.cost)}</td><td>{nf(o.failures, 2)}</td><td>{nf(o.availability * 100, 2)} %</td></tr>; })}</tbody>
          </table>
          <Plot title="Coste anual según la edad de cambio" unit="mil €" digits={1} height={120} x={ages} xUnit="años" xDigits={1} xRange={[0, 30]} yRange={[0, Math.min(120, 1.1 * Math.max(...ages.slice(4).map((a) => evaluate('edad', { ...u, age: a }).cost / 1e3)))]} point={[u.age, evaluate('edad', u).cost / 1e3]}
            series={[{ name: 'Edad fija', color: BLUE, values: ages.map((a) => evaluate('edad', { ...u, age: a }).cost / 1e3) }, { name: 'Esperar a que rompa', color: ORANGE, dash: true, values: ages.map(() => evaluate('averia', u).cost / 1e3) }]} />
          <p>{upkeep.wear <= 1 ? 'Con averías al azar, una pieza vieja no falla más que una nueva: cambiarla por edad solo añade coste.' : best >= 30 ? 'Con estos datos no compensa cambiarla por edad antes de los 30 años.' : <>La edad de cambio más barata es de unos <b>{nf(best, 1)} años</b>.</>}</p>
          <p className="help">Coste de la sustitución: {nf(u.part / 1e3)} mil €, media de turbinas marinas según Carroll y otros (2016). Son supuestos la vida media, el desgaste, las paradas de {u.plannedDays} días si se planifica y {u.failureDays} si rompe, y los {u.price} € por MWh.</p>
        </>
      )}
    </>
  );
}
