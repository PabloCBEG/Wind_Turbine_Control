/**
 * Flexión de la pala y tensión en la torre. Módulo puro, unidades SI.
 *
 * Pala: viga de Euler-Bernoulli empotrada en la raíz, en equilibrio estático con la carga del instante. Rigidez y masa de NREL.
 * Se calcula la flexión fuera del plano de giro, con el efecto centrífugo que tiende a enderezar la pala. La vibración entra como
 * fuerza de inercia del primer modo. No incluye peso, torsión ni flexión en el plano de giro.
 */
import { DEG, NREL, towerSections, TOWER_YOUNG } from '../model/turbine';
import { flapShape, stationRadius, type Section } from './aero';

const N = 60, L = NREL.tipRadius - NREL.hubRadius, dr = L / N, sinCone = Math.sin(NREL.precone * DEG);
/** Radio de los puntos de cálculo, m. */
export const beamRadius = Array.from({ length: N + 1 }, (_, i) => NREL.hubRadius + i * dr);

function interpolate(x: number, xs: readonly number[], ys: readonly number[]) {
  if (x <= xs[0]) return ys[0];
  const i = xs.findIndex((v) => v >= x);
  return i < 0 ? ys.at(-1)! : ys[i - 1] + ((x - xs[i - 1]) / (xs[i] - xs[i - 1])) * (ys[i] - ys[i - 1]);
}
const beamX = NREL.beam.map((b) => NREL.hubRadius + b.x * L);
const along = (key: 'twist' | 'mass' | 'flap' | 'edge') => beamRadius.map((r) => interpolate(r, beamX, NREL.beam.map((b) => b[key])));
const mass = along('mass'), twist = along('twist'), flap = along('flap'), edge = along('edge');
/** Mitad del espesor del perfil: distancia de la fibra más alejada al eje de la viga. */
const depths = NREL.blade.map((s) => { const a = NREL.airfoils[s.airfoil]; return (s.chord * Math.max(...a.upper.map((u, i) => u - a.lower[i]))) / 2; });
const halfDepth = beamRadius.map((r) => interpolate(r, NREL.blade.map((s) => s.r), depths));

const shape = beamRadius.map(flapShape);
/**
 * Primer modo de flexión como masa y muelle: M·ÿ + C·ẏ + (K + Kc·ω²)·y = ∫n·φ dr + F·ω². Masa y rigidez salen de las tablas y la forma
 * de NREL; Kc es el efecto centrífugo y F, el tirón que endereza la conicidad.
 */
export const FLAP = (() => {
  const n = 2000, h = L / n, xs = Array.from({ length: n + 1 }, (_, i) => NREL.hubRadius + i * h), at = (key: 'mass' | 'flap') => xs.map((r) => interpolate(r, beamX, NREL.beam.map((b) => b[key])));
  const m = at('mass'), ei = at('flap'), phi = xs.map(flapShape), c = NREL.flapShape;
  const d1 = xs.map((_, i) => c.reduce((s, a, k) => s + a * (k + 2) * (i / n) ** (k + 1), 0) / L), d2 = xs.map((_, i) => c.reduce((s, a, k) => s + a * (k + 2) * (k + 1) * (i / n) ** k, 0) / L ** 2);
  const pull = new Array<number>(n + 1).fill(0); // tirón centrífugo por unidad de ω²
  for (let i = n - 1; i >= 0; i--) pull[i] = pull[i + 1] + (h / 2) * (m[i] * xs[i] + m[i + 1] * xs[i + 1]);
  const integral = (f: (i: number) => number) => { let s = 0; for (let i = 0; i <= n; i++) s += f(i) * (i === 0 || i === n ? h / 2 : h); return s; };
  const M = integral((i) => m[i] * phi[i] ** 2), K = integral((i) => ei[i] * d2[i] ** 2);
  return { mass: M, stiffness: K, centrifugal: integral((i) => pull[i] * d1[i] ** 2), cone: sinCone * integral((i) => pull[i] * d1[i]), damping: 2 * NREL.flapDamping * Math.sqrt(K * M) };
})();
/** Frecuencia propia de la pala girando a `omega`, Hz. */
export const flapFrequency = (omega: number) => Math.sqrt((FLAP.stiffness + FLAP.centrifugal * omega ** 2) / FLAP.mass) / (2 * Math.PI);

export interface Beam {
  /** Desplazamiento a favor del viento, m; momento flector, N·m; deformación unitaria de la fibra más alejada. */
  deflection: number[]; moment: number[]; strain: number[];
}

/** `load`: fuerza normal al plano de giro en cada punto de `beamRadius`, N/m. */
export function bendBlade(load: readonly number[], omega: number, pitch: number): Beam {
  const moment = new Array<number>(N + 1).fill(0), w = new Array<number>(N + 1).fill(0);
  const flexibility = twist.map((t, i) => { const a = t * DEG + pitch; return Math.cos(a) ** 2 / flap[i] + Math.sin(a) ** 2 / edge[i]; });
  for (let pass = 0; pass < 12; pass++) { // el efecto centrífugo depende de la propia flecha
    let q0 = 0, q1 = 0, c0 = 0, c1 = 0;
    moment[N] = 0;
    for (let i = N - 1; i >= 0; i--) { // integrales desde la punta, por trapecios
      const a = i, b = i + 1, pull = (k: number) => mass[k] * omega * omega * beamRadius[k], out = (k: number) => w[k] - beamRadius[k] * sinCone;
      q0 += (dr / 2) * (load[a] + load[b]); q1 += (dr / 2) * (load[a] * beamRadius[a] + load[b] * beamRadius[b]);
      c0 += (dr / 2) * (pull(a) + pull(b)); c1 += (dr / 2) * (pull(a) * out(a) + pull(b) * out(b));
      moment[i] = q1 - beamRadius[i] * q0 - (c1 - out(i) * c0);
    }
    let slope = 0, change = 0;
    for (let i = 0, y = 0; i < N; i++) {
      const bend = ((moment[i] * flexibility[i] + moment[i + 1] * flexibility[i + 1]) / 2) * dr;
      y += (slope + bend / 2) * dr; slope += bend;
      change = Math.max(change, Math.abs(y - w[i + 1])); w[i + 1] = y;
    }
    if (change < 1e-4) break;
  }
  return { deflection: w, moment, strain: moment.map((m, i) => m * flexibility[i] * halfDepth[i]) };
}

/** Reparte por la pala la fuerza que la aerodinámica da por secciones, nula en la raíz y en la punta, y le resta la inercia de la vibración. */
export function loadAlong(sections: readonly Section[], flapAcceleration = 0) {
  const xs = [NREL.hubRadius, ...stationRadius, NREL.tipRadius], ys = [0, ...sections.map((s) => s.normal), 0];
  return beamRadius.map((r, i) => interpolate(r, xs, ys) - mass[i] * shape[i] * flapAcceleration);
}

/** Tensión máxima en la base de la torre, Pa, para un momento flector: σ = M·R/I, con I = EI/E. */
export const towerStress = (moment: number) => (moment * towerSections[0].outerRadius * TOWER_YOUNG) / NREL.tower[0].stiffness;
