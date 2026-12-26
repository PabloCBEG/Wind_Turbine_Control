import { useEffect, useState } from 'react';
import { EXPERIMENTS, type Row } from '../../content/experiments';
import { summarize, toCsv, type Summary } from '../../engine/experiment';
import type { Sample } from '../../engine/simulation';
import { RPM } from '../../model/turbine';
import { nf, power } from '../format';
import { runExperiment } from '../lab';
import { BLUE, ORANGE, Plot } from '../Plot';
import { canSave, saveText } from '../save';
import { Slider } from '../Slider';

const ROWS: [Row, string, (s: Summary) => string][] = [
  ['wind', 'Viento', (s) => `${nf(s.wind, 1)} m/s`],
  ['windPower', 'Potencia del viento', (s) => power(s.windPower)],
  ['electricPower', 'Potencia generada', (s) => power(s.electricPower)],
  ['cp', 'Cp', (s) => (s.cp === null ? '—' : nf(s.cp, 3))],
  ['rpm', 'Velocidad del rotor', (s) => `${nf(s.rpm, 2)} rpm`],
  ['generatorRpm', 'Velocidad del generador', (s) => `${nf(s.generatorRpm)} rpm`],
  ['losses', 'Pérdidas de eje a bornes', (s) => power(s.losses)],
  ['reactive', 'Potencia reactiva', (s) => `${nf(s.reactive / 1e6, 2)} Mvar`],
  ['statorCurrent', 'Corriente del estátor', (s) => `${nf(s.statorCurrent)} A`],
  ['rotorCurrent', 'Corriente del rotor', (s) => `${nf(s.rotorCurrent)} A`],
  ['pitch', 'Paso de pala', (s) => `${nf(s.pitch, 1)}°`],
  ['thrust', 'Empuje', (s) => `${nf(s.thrust / 1e3)} kN`],
  ['peakRpm', 'Velocidad máxima del rotor', (s) => `${nf(s.peakRpm, 2)} rpm`],
  ['powerSpread', 'Variación de la potencia (desviación típica)', (s) => power(s.powerSpread)],
  ['bendingRange', 'Variación de la flexión de pala', (s) => `${nf(s.bendingRange / 1e6, 2)} MN·m`],
  ['vibration', 'Vibración máxima de la góndola', (s) => `${nf(s.vibration, 2)} m/s²`],
  ['bladeFatigue', 'Fatiga de pala, carga equivalente', (s) => `${nf(s.bladeFatigue / 1e6, 2)} MN·m`],
  ['towerFatigue', 'Fatiga de torre, carga equivalente', (s) => `${nf(s.towerFatigue / 1e6, 1)} MPa`],
  ['tipMax', 'Punta de pala, máximo', (s) => `${nf(s.tipMax, 1)} m`],
  ['tripped', 'Parada de protección', (s) => (s.tripped ? 'sí' : 'no')],
  ['overshoot', 'Sobrepaso de velocidad', (s) => `${nf(s.overshoot, 1)} %`],
  ['settling', 'Tiempo hasta estabilizarse a ±1 %', (s) => (s.settling === null ? 'no se estabiliza' : `${nf(s.settling)} s`)],
  ['peakShaft', 'Par máximo en el eje lento', (s) => `${nf(s.peakShaft / 1e6, 2)} MN·m`],
];
interface Result { id: string; names: string[]; runs: Sample[][] }

export function Experiments() {
  const [id, setId] = useState(EXPERIMENTS[0].id), [values, setValues] = useState<Record<string, number>>({});
  const [progress, setProgress] = useState<number | null>(null), [result, setResult] = useState<Result | null>(null);
  const [savable, setSavable] = useState(false), [notice, setNotice] = useState('');
  useEffect(() => { void canSave.then(setSavable); }, []);
  const e = EXPERIMENTS.find((x) => x.id === id)!;
  const p = Object.fromEntries(e.parameters.map((q) => [q.id, values[`${id}.${q.id}`] ?? q.initial]));

  const run = async () => {
    const scenarios = e.scenarios(p);
    setResult(null); setNotice(''); setProgress(0);
    const runs = await runExperiment(scenarios, setProgress);
    setResult({ id, names: scenarios.map((s) => s.name), runs }); setProgress(null);
  };
  const change = () => { setResult(null); setNotice(''); };
  const csv = () => toCsv(result!.runs.map((samples, i) => ({ name: result!.names[i], samples })));
  const sums = result?.runs.map(summarize);
  const plot = (title: string, unit: string, digits: number, f: (s: Sample) => number, max: number) => {
    const all = result!.runs.map((r) => r.map(f));
    return <Plot key={title} title={title} unit={unit} digits={digits} height={130} x={result!.runs[0].map((s) => s.time)} xUnit="s" xDigits={1} xRange={[0, Math.round(result!.runs[0].at(-1)!.time)]}
      yRange={[Math.min(0, ...all.flat().map((v) => Math.floor(v * 1.05))), Math.max(max, ...all.flat().map((v) => v * 1.05))]} series={all.map((v, i) => ({ name: 'AB'[i], color: [BLUE, ORANGE][i], values: v }))} sync="ensayo" />;
  };
  return (
    <>
      <label className="choose" htmlFor="ensayo">Ensayo
        <select id="ensayo" value={id} disabled={progress !== null} onChange={(x) => { setId(x.target.value); change(); }}>{EXPERIMENTS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
      </label>
      <p>{e.question}</p>
      {e.parameters.map((q) => <Slider key={q.id} {...q} id={`ensayo-${q.id}`} value={p[q.id]} disabled={progress !== null} onChange={(v) => { setValues({ ...values, [`${id}.${q.id}`]: v }); change(); }} />)}
      <button className="toggle primary" disabled={progress !== null} onClick={() => void run()}>{progress === null ? 'Ejecutar ensayo' : `Calculando, ${nf(progress * 100)} %`}</button>
      {result && sums && (
        <>
          <table data-testid="resultados">
            <thead><tr><th>Media de los últimos 10 s</th>{result.names.map((n) => <th key={n}>{n}</th>)}</tr></thead>
            <tbody>{ROWS.filter(([k]) => e.rows.includes(k)).map(([, label, f]) => <tr key={label}><td>{label}</td>{sums.map((s, i) => <td key={i}>{f(s)}</td>)}</tr>)}</tbody>
          </table>
          {sums[0].electricPower > 1e3 && <p data-testid="conclusion">La potencia generada en B es <b>{nf(sums[1].electricPower / sums[0].electricPower, 2)} veces</b> la de A. La del viento es {nf(sums[1].windPower / sums[0].windPower, 2)} veces.</p>}
          {plot('Potencia generada', 'MW', 2, (s) => s.electricPower / 1e6, 1)}
          {plot('Velocidad del rotor', 'rpm', 2, (s) => s.omega / RPM, 14)}
          {plot('Paso de pala', '°', 1, (s) => (s.pitch * 180) / Math.PI, 10)}
          {(result.id === 'orientacion' || result.id === 'veleta') && plot('Error de orientación', '°', 1, (s) => s.heading - s.direction, 5)}
          <p className="help">Eje horizontal: segundos desde el inicio. Los ensayos usan una copia aparte del simulador y no alteran la turbina de la escena.</p>
          <div className="toggles">
            {savable && <button className="toggle" onClick={() => void saveText(`ensayo-${result.id}.csv`, csv()).then(() => setNotice(''), () => setNotice('No se ha guardado el archivo.'))}>Descargar CSV</button>}
            <button className="toggle" onClick={() => void navigator.clipboard.writeText(csv()).then(() => setNotice('Datos copiados.'), () => setNotice('El navegador no permite copiar.'))}>Copiar datos</button>
            <span role="status">{notice}</span>
          </div>
        </>
      )}
    </>
  );
}
