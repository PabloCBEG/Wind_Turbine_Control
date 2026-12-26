import { BETZ } from '../../engine/aero';
import { DEG, RPM } from '../../model/turbine';
import { nf } from '../format';
import { useLab } from '../lab';
import { BLUE, Plot } from '../Plot';

export function Curve() {
  const curve = useLab((s) => s.curve), frame = useLab((s) => s.frame);
  if (!curve || !frame) return <p>Calculando la curva…</p>;
  const s = frame.sample, x = curve.map((p) => p.wind), inRange = s.wind >= 3 && s.wind <= 25;
  const common = { x, xRange: [0, 26] as [number, number], xUnit: 'm/s', xDigits: 1 };
  return (
    <>
      <p>Cada punto es el equilibrio que alcanza esta turbina con viento constante. El punto oscuro es su estado ahora mismo.</p>
      <Plot {...common} height={190} title="Potencia entregada" unit="MW" digits={2} yRange={[0, 6]} point={inRange ? [s.wind, s.electricPower / 1e6] : null}
        series={[
          { name: 'Turbina', color: BLUE, values: curve.map((p) => p.electric / 1e6) },
          { name: 'Límite de Betz', color: '#52646d', dash: true, values: curve.map((p) => (p.available * BETZ) / 1e6) },
        ]} />
      <Plot {...common} height={120} title="Coeficiente de potencia, Cp" unit="" digits={3} yRange={[0, 0.6]} point={inRange && s.cp !== null ? [s.wind, s.cp] : null}
        series={[{ name: 'Cp', color: BLUE, values: curve.map((p) => p.cp) }]} />
      <Plot {...common} height={120} title="Paso de pala" unit="°" yRange={[0, 25]} point={inRange ? [s.wind, s.pitch / DEG] : null}
        series={[{ name: 'Paso', color: BLUE, values: curve.map((p) => p.pitch / DEG) }]} />
      <p className="help">Eje horizontal: viento a la altura del buje, m/s. Durante un cambio de viento el punto se aparta de la curva: el rotor tarda en acelerar porque pesa mucho.</p>
      <details>
        <summary>Ver la tabla</summary>
        <table>
          <thead><tr><th>Viento (m/s)</th><th>Potencia (MW)</th><th>Rotor (rpm)</th><th>Paso (°)</th><th>Cp</th></tr></thead>
          <tbody>{curve.filter((p) => p.wind % 1 === 0).map((p) => <tr key={p.wind}><td>{p.wind}</td><td>{nf(p.electric / 1e6, 2)}</td><td>{nf(p.omega / RPM, 2)}</td><td>{nf(p.pitch / DEG, 1)}</td><td>{nf(p.cp, 3)}</td></tr>)}</tbody>
        </table>
      </details>
    </>
  );
}
