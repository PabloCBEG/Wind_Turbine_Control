import * as THREE from 'three';
import { DEG, NREL } from '../../model/turbine';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Posición del eje de paso en fracción de cuerda: centro en la raíz circular y 37,5 % en la zona de perfiles. */
export function pitchAxis(r: number): number {
  const t = THREE.MathUtils.clamp((r - NREL.blade[1].r) / (NREL.blade[4].r - NREL.blade[1].r), 0, 1);
  return lerp(0.5, 0.375, t);
}

type Station = (typeof NREL.blade)[number];
/**
 * Interpolación cúbica monótona (Fritsch-Carlson): pasa por todos los puntos de NREL sin inventar máximos
 * y evita las aristas que dejaría unir las secciones con rectas.
 */
function monotone(i: number, t: number, get: (s: Station) => number): number {
  const b = NREL.blade, slope = (k: number) => (get(b[k + 1]) - get(b[k])) / (b[k + 1].r - b[k].r);
  const tangent = (k: number) => {
    if (k === 0) return slope(0);
    if (k === b.length - 1) return slope(k - 1);
    const l = slope(k - 1), r = slope(k);
    if (l * r <= 0) return 0;
    const h0 = b[k].r - b[k - 1].r, h1 = b[k + 1].r - b[k].r, w0 = 2 * h1 + h0, w1 = h1 + 2 * h0;
    return (w0 + w1) / (w0 / l + w1 / r);
  };
  const h = b[i + 1].r - b[i].r, t2 = t * t, t3 = t2 * t;
  return get(b[i]) * (2 * t3 - 3 * t2 + 1) + h * tangent(i) * (t3 - 2 * t2 + t) + get(b[i + 1]) * (3 * t2 - 2 * t3) + h * tangent(i + 1) * (t3 - t2);
}

/** Cuerda, torsión y contorno a un radio dado, a partir de las secciones de NREL. */
export function bladeSection(r: number) {
  const b = NREL.blade;
  const i = THREE.MathUtils.clamp(b.findIndex((s) => s.r >= r) - 1, 0, b.length - 2);
  const t = r >= b[b.length - 1].r ? 1 : THREE.MathUtils.clamp((r - b[i].r) / (b[i + 1].r - b[i].r), 0, 1);
  const k = r >= b[b.length - 1].r ? b.length - 2 : i;
  const f0 = NREL.airfoils[b[k].airfoil], f1 = NREL.airfoils[b[k + 1].airfoil], u = t * t * (3 - 2 * t);
  const blend = (side: 'upper' | 'lower') => f0[side].map((y, j) => lerp(y, f1[side][j], u));
  return { chord: monotone(k, t, (s) => s.chord), twist: monotone(k, t, (s) => s.twist), x: f0.x, upper: blend('upper'), lower: blend('lower') };
}

/**
 * Pala en su marco local: Y a lo largo de la envergadura (medida desde el eje del rotor),
 * +Z hacia el borde de ataque (sentido de giro) y +X hacia sotavento (cara de succión).
 */
export function bladeGeometry(): THREE.BufferGeometry {
  const root = NREL.hubRadius, tip = NREL.tipRadius, spans: number[] = [];
  for (let i = 0; i <= 64; i++) spans.push(lerp(root, tip - 0.5, i / 64));
  // Remate redondeado del último medio metro: criterio estético, NREL termina la pala en corte recto.
  const cap = [0.35, 0.65, 0.88, 1].map((t) => ({ r: tip - 0.5 + 0.5 * t, k: Math.sqrt(Math.max(0, 1 - t * t)) }));
  const rows = [...spans.map((r) => ({ r, k: 1 })), ...cap];
  const pos: number[] = [], idx: number[] = [];
  let ring = 0;
  rows.forEach(({ r, k }) => {
    const s = bladeSection(r), axis = pitchAxis(r), c = s.chord * Math.max(k, 0.02), th = s.twist * DEG;
    const n = s.x.length;
    const loop: [number, number][] = [];
    for (let j = n - 1; j >= 0; j--) loop.push([s.x[j], s.upper[j]]);
    for (let j = 1; j < n; j++) loop.push([s.x[j], s.lower[j]]);
    ring = loop.length;
    loop.forEach(([xc, yc]) => {
      const z = (axis - xc) * c, x = yc * c;
      pos.push(x * Math.cos(th) - z * Math.sin(th), r, x * Math.sin(th) + z * Math.cos(th));
    });
  });
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < ring; j++) {
    const a = i * ring + j, b = i * ring + ((j + 1) % ring), c = a + ring, d = b + ring;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
