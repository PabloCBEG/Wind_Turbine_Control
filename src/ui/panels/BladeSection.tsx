import { useState } from 'react';
import { polar, stationRadius } from '../../engine/aero';
import { DEG, NREL } from '../../model/turbine';
import { nf } from '../format';
import { useLab } from '../lab';
import { BLUE, Plot } from '../Plot';
import { Slider } from '../Slider';

const C = { air: '#00806b', lift: '#257de0', drag: '#f47230' };
const stations = NREL.blade.filter((s) => s.r > NREL.hubRadius && s.r < NREL.tipRadius);

/** Flecha en el dibujo. Las coordenadas crecen hacia arriba (a sotavento) y hacia la derecha (borde de salida). */
function Arrow({ from, to, color, label, side = 1 }: { from: [number, number]; to: [number, number]; color: string; label: string; side?: 1 | -1 }) {
  const dx = to[0] - from[0], dy = to[1] - from[1], n = Math.hypot(dx, dy);
  if (n < 2) return null;
  const u = [dx / n, dy / n], b = [to[0] - u[0] * 9, to[1] - u[1] * 9];
  return (
    <g>
      <line x1={from[0]} y1={-from[1]} x2={b[0]} y2={-b[1]} stroke={color} strokeWidth="2.5" />
      <polygon points={`${to[0]},${-to[1]} ${b[0] - u[1] * 4.5},${-(b[1] + u[0] * 4.5)} ${b[0] + u[1] * 4.5},${-(b[1] - u[0] * 4.5)}`} fill={color} />
      <text x={to[0] + 7 * side} y={-to[1] - 5} textAnchor={side > 0 ? 'start' : 'end'}>{label}</text>
    </g>
  );
}

export function BladeSection() {
  const [i, setI] = useState(12);
  const frame = useLab((s) => s.frame);
  if (!frame) return <p>Arrancando el cálculo…</p>;
  const s = frame.sections[0][i], st = stations[i], foil = NREL.airfoils[st.airfoil], round = st.airfoil < 2;
  const theta = st.twist * DEG + frame.sample.pitch, chord = 150, axis = 0.3;
  const place = (x: number, y: number): [number, number] => { // cuerda girada θ respecto al plano de giro
    const px = (x - axis) * chord, py = y * chord;
    return [px * Math.cos(theta) - py * Math.sin(theta), px * Math.sin(theta) + py * Math.cos(theta)];
  };
  const outline = [...foil.x.map((x, k) => place(x, foil.upper[k])), ...foil.x.map((x, k) => place(x, foil.lower[k])).reverse()];
  const attack = s.attack / DEG, wind: [number, number] = [Math.cos(s.inflow), Math.sin(s.inflow)];
  const at = place(0.25, 0), nose = place(0, 0), scale = 62; // px por unidad de coeficiente
  const lift: [number, number] = [at[0] - wind[1] * s.cl * scale, at[1] + wind[0] * s.cl * scale];
  const drag: [number, number] = [at[0] + wind[0] * s.cd * scale, at[1] + wind[1] * s.cd * scale];
  const range = Array.from({ length: 81 }, (_, k) => k / 2 - 10), curve = range.map((a) => polar(st.airfoil, a)[0]);
  // Primer máximo de sustentación: a partir de ahí el flujo se desprende.
  const peak = range.findIndex((a, k) => a > 2 && k < range.length - 1 && curve[k + 1] < curve[k]);
  const stalled = !round && peak > 0 && attack > range[peak];
  return (
    <>
      <Slider id="radio" label="Distancia al eje" text={`${nf(stationRadius[i], 1)} m`} value={i} min={0} max={stations.length - 1} step={1} unit="" onChange={setI} />
      <p className="radius" data-testid="radio">Pala 1 · perfil {round ? 'cilíndrico' : foil.name.replace('_A17', '')} · cuerda {nf(st.chord, 2)} m</p>
      <svg className="foil" viewBox="-170 -130 340 230" role="img" aria-label={`Sección de pala con ángulo de ataque de ${nf(attack, 1)} grados`}>
        <line x1="-165" x2="165" y1="0" y2="0" stroke="#9fb0b7" strokeWidth="1" /><text x="165" y="14" textAnchor="end" className="soft">plano de giro</text>
        <polygon points={outline.map(([x, y]) => `${x},${-y}`).join(' ')} fill="#dfe7ea" stroke="#52646d" strokeWidth="1.2" />
        <Arrow from={[nose[0] - wind[0] * 105, nose[1] - wind[1] * 105]} to={[nose[0] - wind[0] * 8, nose[1] - wind[1] * 8]} color={C.air} label="" />
        <Arrow from={at} to={lift} color={C.lift} label="sustentación" side={-1} />
        <Arrow from={at} to={drag} color={C.drag} label="resistencia" />
      </svg>
      <ul className="key">
        <li><i style={{ background: C.air }} />Aire que ve la pala: {nf(s.relative, 1)} m/s</li>
        <li><i style={{ background: C.lift }} />Coef. de sustentación: {nf(s.cl, 2)}</li>
        <li><i style={{ background: C.drag }} />Coef. de resistencia: {nf(s.cd, 3)}</li>
      </ul>
      <p className="help">La pala se mueve hacia la izquierda y el viento entra desde abajo. Las flechas de fuerza son proporcionales a los coeficientes; la del aire indica solo la dirección.</p>
      <dl className="values">
        <div><dt>Ángulo de ataque</dt><dd data-testid="ataque">{nf(attack, 1)}°</dd></div>
        <div><dt>Torsión más paso</dt><dd>{nf(theta / DEG, 1)}°</dd></div>
        <div><dt>Frenado del viento (inducción)</dt><dd>{nf(s.induction, 2)}</dd></div>
        <div><dt>Fuerza que hace girar</dt><dd>{nf(s.tangential)} N/m</dd></div>
      </dl>
      {round ? <p className="help">Junto al buje la pala es un cilindro por resistencia estructural: no da sustentación, solo resistencia.</p> : (
        <>
          <Plot title="Sustentación según el ángulo de ataque" unit="" digits={2} x={range} xUnit="°" xDigits={1} xRange={[-10, 30]} yRange={[-1, 2]} height={130}
            point={attack >= -10 && attack <= 30 ? [attack, s.cl] : null} series={[{ name: 'Cl', color: BLUE, values: curve }]} />
          <p className="help">{stalled ? `Esta sección está en pérdida: por encima de ${nf(range[peak], 0)}° el aire se despega del perfil y la sustentación deja de crecer.` : `Por encima de unos ${nf(range[peak], 0)}° este perfil entra en pérdida: el aire se despega y la sustentación deja de crecer.`}</p>
        </>
      )}
    </>
  );
}
