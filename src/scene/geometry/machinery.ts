/**
 * Geometría de la maquinaria. Marco del eje: X a sotavento a lo largo del eje del rotor, con X = 0 en el eje de la torre.
 * Las dimensiones que NREL no publica son representativas y se eligen aquí, en un solo sitio.
 */
import * as THREE from 'three';
import { GEARBOX as G, GENERATOR, NREL, highSpeedOffset, towerSections } from '../../model/turbine';
import { externalGear, internalGear, polar } from './gears';
import { at, box, boltsX, flip, merge, revolveX, revolveY, tubeX, tubeY } from './solids';

const TAU = Math.PI * 2;
const pitchRadius = (teeth: number, module: number) => (teeth * module) / 2;
/** Posiciones a lo largo del eje (m). */
export const X = {
  hub: -NREL.overhang, bearingFront: -1.75, bearingRear: 0.75, stage1: 2.15, stage2: 3.15, stage3: 3.85,
  brake: 4.55, coupling: 5.15, generator: 7.35, slipRings: 8.85,
} as const;
export const carrierRadius = (s: typeof G.stage1 | typeof G.stage2) => pitchRadius(s.sun + s.planet, s.module);

export const pitchBearing = () => {
  // Marco de pala: el eje de giro es Y.
  const r = NREL.blade[0].chord / 2;
  return merge([tubeY(1.36, 1.5, r + 0.04, r - 0.16, 72), tubeY(1.5, 1.58, r + 0.08, r - 0.12, 72),
    ...boltsX(0, r - 0.02, 54, 0.022, 0.05).map((g) => at(g, 0, 1.6, 0, 0, 0, Math.PI / 2))]);
};
export const pitchDrive = () => merge([
  tubeY(0.5, 1.0, 0.17, 0, 24), tubeY(1.0, 1.18, 0.21, 0, 24), tubeY(1.18, 1.34, 0.12, 0, 16), box(0.26, 0.2, 0.26, 0, 0.43, 0),
]);

export const spinner = () => {
  const outer: [number, number][] = [], n = 22;
  for (let i = 0; i <= n; i++) { const a = (Math.PI / 2) * (i / n); outer.push([-0.4 - 2.75 * Math.cos(a), 2.62 * Math.sin(a) ** 0.85]); }
  outer.push([1.9, 2.5]);
  const inner = [...outer].reverse().map(([x, r]): [number, number] => [x < -0.4 ? x + 0.06 : x, Math.max(0, r - 0.06)]);
  return revolveX([...outer, ...inner], 96);
};

export const mainShaft = () => merge([
  revolveX([[-2.97, 0.25], [-2.97, 1.0], [-2.8, 1.0], [-2.68, 0.72], [-2.2, 0.62], [-1.3, 0.6], [0.4, 0.44], [1.15, 0.42], [1.45, 0.42], [1.45, 0.25]], 72),
  ...boltsX(-2.76, 0.88, 36, 0.035, 0.09),
]);
const bearingHousing = (x: number, bore: number, r: number, w: number) => merge([
  revolveX([[x - w / 2, bore], [x - w / 2, r - 0.08], [x - w / 2 + 0.08, r], [x + w / 2 - 0.08, r], [x + w / 2, r - 0.08], [x + w / 2, bore]], 64),
  box(w, 0.3, 2 * r + 0.7, x, -r + 0.12, 0), ...boltsX(x + w / 2 + 0.02, r - 0.14, 20, 0.03, 0.05),
]);
export const mainBearings = () => merge([bearingHousing(X.bearingFront, 0.63, 1.02, 0.62), bearingHousing(X.bearingRear, 0.45, 0.82, 0.46)]);

const ringOuter = (s: typeof G.stage1 | typeof G.stage2) => pitchRadius(s.ring, s.module) + s.module * 6;
export const ringGear = (s: typeof G.stage1 | typeof G.stage2) => internalGear(s.ring, s.module, s.width, ringOuter(s));
export const sunGear = (s: typeof G.stage1 | typeof G.stage2, shaftTo: number) =>
  merge([externalGear(s.sun, s.module, s.width * 1.08, 0), tubeX(s.width / 2, shaftTo, pitchRadius(s.sun, s.module) * 0.62)]);
export const planetGear = (s: typeof G.stage1 | typeof G.stage2) =>
  externalGear(s.planet, s.module, s.width * 0.96, pitchRadius(s.planet, s.module) * 0.5);
/** Portasatélites: dos discos unidos por los pernos sobre los que giran los satélites. */
export const carrier = (s: typeof G.stage1 | typeof G.stage2, inputFrom: number, inputRadius: number) => {
  const rc = carrierRadius(s), rp = pitchRadius(s.planet, s.module), w = s.width, disc = w * 0.14;
  const r = rc + rp * 0.55, sunClear = pitchRadius(s.sun, s.module) * 1.15;
  const parts = [
    tubeX(-w / 2 - disc - 0.02, -w / 2 - 0.02, r, 0), tubeX(w / 2 + 0.02, w / 2 + 0.02 + disc, r, sunClear),
    tubeX(inputFrom, -w / 2 - disc, inputRadius),
  ];
  for (let i = 0; i < s.planets; i++) {
    const [y, z] = polar(rc, (TAU * i) / s.planets);
    parts.push(at(tubeX(-w / 2 - disc - 0.04, w / 2 + disc + 0.04, rp * 0.46), 0, y, z));
  }
  return merge(parts);
};
export const bullGear = () => externalGear(G.stage3.wheel, G.stage3.module, G.stage3.width, 0.1, 6);
export const pinionGear = () => merge([
  externalGear(G.stage3.pinion, G.stage3.module, G.stage3.width * 1.1, 0), tubeX(-0.32, X.brake - X.stage3 - 0.2, 0.075),
]);

/** Contorno de la etapa paralela: envuelve rueda y piñón. */
function dropCase(x0: number, x1: number, inset: number) {
  const r1 = 0.68 - inset, r2 = 0.32 - inset, d = highSpeedOffset, shape = new THREE.Shape(), k = Math.asin((r1 - r2) / d);
  // Tangentes comunes a dos círculos centrados en (0,0) y (0,d).
  shape.absarc(0, 0, r1, Math.PI - k, TAU + k, false);
  shape.absarc(0, d, r2, k, Math.PI - k, false);
  const g = new THREE.ExtrudeGeometry(shape, { depth: x1 - x0 - 2 * inset, bevelEnabled: false, curveSegments: 32 });
  g.rotateY(Math.PI / 2); g.translate(x0 + inset, 0, 0);
  return g;
}
export const gearboxCase = () => {
  const r1 = ringOuter(G.stage1), r2 = ringOuter(G.stage2), a = X.stage1 - G.stage1.width / 2 - 0.2, b = X.stage1 + G.stage1.width / 2 + 0.16;
  const c = X.stage2 + G.stage2.width / 2 + 0.12, d = X.stage3 + 0.28, wall = 0.05;
  const shell = revolveX([
    [a, 0.46], [a, r1 - 0.12], [a + 0.12, r1 + wall], [b, r1 + wall], [b + 0.1, r2 + wall], [c, r2 + wall],
    [c, r2], [b + 0.06, r2], [b - 0.04, r1], [a + 0.13, r1], [a + wall, r1 - 0.14], [a + wall, 0.46],
  ], 96);
  const flange = (x: number, r: number, n: number) => [tubeX(x - 0.04, x + 0.04, r + 0.09, r + 0.01, 96), ...boltsX(x + 0.055, r + 0.05, n, 0.018, 0.04)];
  // Brazos de reacción: transmiten el par de la carcasa a la bancada.
  const arms = [-1, 1].map((k) => box(0.36, 0.3, 0.62, a + 0.42, -0.35, k * (r1 + 0.2)));
  return merge([shell, ...flange(a + 0.2, r1, 40), ...flange(b - 0.06, r1, 40), ...flange(c - 0.05, r2, 28),
    dropCase(c, d, 0), flip(dropCase(c, d, wall)), ...arms]);
};

export const brakeDisc = () => merge([tubeX(-0.03, 0.03, 0.4, 0.07, 64), tubeX(-0.12, 0.12, 0.14, 0, 32)]);
export const brakeCaliper = () => merge([
  box(0.13, 0.3, 0.3, -0.11, 0.24, 0.2), box(0.13, 0.3, 0.3, 0.11, 0.24, 0.2), box(0.35, 0.12, 0.3, 0, 0.45, 0.2),
]);
export const coupling = () => merge([
  tubeX(-0.48, 0.72, 0.075), tubeX(-0.36, -0.28, 0.24), tubeX(-0.24, -0.16, 0.24), tubeX(-0.16, 0.4, 0.15), tubeX(0.4, 0.48, 0.24), tubeX(0.52, 0.6, 0.24),
  ...boltsX(-0.26, 0.19, 8, 0.022, 0.24), ...boltsX(0.5, 0.19, 8, 0.022, 0.24),
]);

// Generador. X = 0 en el centro del núcleo.
const CORE = 1.3, STATOR = { outer: 0.66, bore: 0.45 }, GAP = 0.006;
/** Chapa magnética con ranuras abiertas hacia el entrehierro. */
function lamination(slots: number, bore: number, outer: number, slotDepth: number, inward: boolean) {
  const shape = new THREE.Shape(), face = inward ? bore : outer, bottom = inward ? bore + slotDepth : outer - slotDepth;
  const pts: THREE.Vector2[] = [], step = TAU / slots;
  for (let i = 0; i < slots; i++) {
    const c = i * step, q = step * 0.26;
    for (const [r, a] of [[face, c - step / 2], [face, c - q], [bottom, c - q], [bottom, c + q], [face, c + q]]) pts.push(new THREE.Vector2(r * Math.cos(a), r * Math.sin(a)));
  }
  if (inward) { shape.absarc(0, 0, outer, 0, TAU, false); shape.holes.push(new THREE.Path([...pts].reverse())); }
  else { shape.setFromPoints(pts); shape.holes.push(new THREE.Path().absarc(0, 0, bore, 0, TAU, true)); }
  const g = new THREE.ExtrudeGeometry(shape, { depth: CORE, bevelEnabled: false, curveSegments: 64 });
  g.translate(0, 0, -CORE / 2); g.rotateY(Math.PI / 2);
  return g;
}
const winding = (slots: number, r: number, h: number, headIn: number, headOut: number) => {
  const width = ((TAU * r) / slots) * 0.46;
  const bars = Array.from({ length: slots }, (_, i) => {
    const a = (TAU * i) / slots, [y, z] = polar(r, a);
    return at(new THREE.BoxGeometry(CORE + 0.16, h, width), 0, y, z, a - Math.PI / 2, 0, 0);
  });
  const e = CORE / 2 + 0.06, head = (s: number) => revolveX([[s * e, headIn], [s * (e + 0.03), headOut], [s * (e + 0.16), headOut - 0.01], [s * (e + 0.2), (headIn + headOut) / 2], [s * (e + 0.14), headIn]].sort(() => 0) as [number, number][], 72);
  return merge([...bars, head(1), flip(head(-1))]);
};
export const statorCore = () => lamination(GENERATOR.statorSlots, STATOR.bore, STATOR.outer, 0.085, true);
export const statorWinding = () => winding(GENERATOR.statorSlots, STATOR.bore + 0.048, 0.07, STATOR.bore + 0.01, STATOR.bore + 0.1);
export const rotorCore = () => merge([
  lamination(GENERATOR.rotorSlots, 0.13, STATOR.bore - GAP, 0.08, false), tubeX(-1.35, X.slipRings - X.generator + 0.25, 0.13),
]);
export const rotorWinding = () => winding(GENERATOR.rotorSlots, STATOR.bore - GAP - 0.046, 0.066, STATOR.bore - 0.11, STATOR.bore - 0.02);
export const generatorCase = () => {
  const r = 0.76, w = 0.05, a = -1.12, b = 1.12;
  const fins = Array.from({ length: 28 }, (_, i) => {
    const t = (TAU * i) / 28, [y, z] = polar(r + 0.04, t);
    return at(new THREE.BoxGeometry(1.9, 0.1, 0.025), 0, y, z, t - Math.PI / 2, 0, 0);
  });
  return merge([
    revolveX([[a, 0.14], [a, r - 0.05], [a + 0.05, r], [b - 0.05, r], [b, r - 0.05], [b, 0.14], [b - w, 0.14], [b - w, r - w], [a + w, r - w], [a + w, 0.14]], 72),
    ...fins, box(0.3, 0.34, 1.5, -0.7, -0.72, 0), box(0.3, 0.34, 1.5, 0.7, -0.72, 0), box(0.6, 0.32, 0.5, 0.2, 0.93, 0),
  ]);
};
export const slipRings = () => merge([-0.13, 0, 0.13].map((x) => tubeX(x - 0.035, x + 0.035, 0.2, 0.13, 48)));
export const brushes = () => merge([
  ...[-0.13, 0, 0.13].flatMap((x) => [box(0.045, 0.12, 0.09, x, 0.262, 0), box(0.045, 0.12, 0.09, x, -0.262, 0)]),
  box(0.42, 0.04, 0.16, 0, 0.34, 0), box(0.42, 0.04, 0.16, 0, -0.34, 0),
]);

// Marco de la góndola: Y = 0 en la cabeza de la torre, sin inclinación.
export const bedplate = () => {
  const beam = (x0: number, x1: number, z: number) => [
    box(x1 - x0, 0.06, 0.34, (x0 + x1) / 2, 0.98, z), box(x1 - x0, 0.06, 0.34, (x0 + x1) / 2, 0.4, z), box(x1 - x0, 0.56, 0.05, (x0 + x1) / 2, 0.69, z),
  ];
  const front = new THREE.Shape([[-2.1, 0.72], [-2.1, 1.12], [1.35, 1.0], [1.35, 0.42], [0.9, 0.36], [-1.4, 0.36]].map(([x, y]) => new THREE.Vector2(x, y)));
  const cheeks = [-1.42, 1.08].map((z) => at(new THREE.ExtrudeGeometry(front, { depth: 0.34, bevelEnabled: false }), 0, 0, z));
  return merge([
    ...cheeks, tubeY(0.36, 0.52, 1.75, 1.05, 72), box(0.3, 0.42, 2.3, -1.7, 0.78, 0), box(0.24, 0.3, 2.3, 0.95, 0.72, 0),
    ...beam(1.35, 9.2, -1.25), ...beam(1.35, 9.2, 1.25), ...[4.6, 6.3, 8.0, 9.1].map((x) => box(0.16, 0.44, 2.3, x, 0.62, 0)),
  ]);
};
export const cooler = () => merge([
  box(0.12, 1.0, 3.2, 0, 0.72, 0), ...Array.from({ length: 27 }, (_, i) => box(0.2, 0.9, 0.02, 0, 0.72, -1.5 + i * 0.1154)),
  box(0.26, 0.08, 3.36, 0, 1.26, 0), box(0.26, 0.08, 3.36, 0, 0.18, 0), box(0.1, 0.2, 0.1, 0, 0.08, -1.3), box(0.1, 0.2, 0.1, 0, 0.08, 1.3),
]);
export const controlCabinet = () => merge([box(0.8, 1.7, 0.5), box(0.36, 1.5, 0.02, -0.19, 0, -0.26), box(0.36, 1.5, 0.02, 0.19, 0, -0.26)]);
export const mast = () => merge([tubeY(0, 1.25, 0.035, 0, 16), at(tubeX(-0.45, 0.45, 0.025, 0, 12), 0, 1.0, 0, 0, Math.PI / 2, 0)]);
export const cups = () => merge([tubeY(-0.12, 0.05, 0.02, 0, 12), ...[0, 1, 2].flatMap((i) => {
  const a = (TAU * i) / 3, x = 0.13 * Math.cos(a), z = 0.13 * Math.sin(a);
  return [at(new THREE.SphereGeometry(0.045, 16, 10, 0, Math.PI), x, 0.03, z, 0, -a, 0), at(tubeX(0, 0.13, 0.007, 0, 6), 0, 0.03, 0, 0, -a, 0)];
})]);
export const vane = () => merge([tubeY(-0.12, 0.06, 0.02, 0, 12), tubeX(-0.16, 0.2, 0.01, 0, 8), box(0.16, 0.16, 0.008, 0.24, 0.03, 0)]);

const topR = towerSections[towerSections.length - 1].outerRadius;
export const YAW = { teeth: 120, module: (2 * (topR + 0.06)) / 120, pinion: 14 };
/** La corona gira sobre Y: se construye en X y se tumba. */
const upright = (g: THREE.BufferGeometry) => { g.rotateZ(Math.PI / 2); return g; };
export const yawRing = () => at(upright(externalGear(YAW.teeth, YAW.module, 0.16, topR - 0.22)), 0, 0.1, 0);
export const yawBearing = () => tubeY(0.18, 0.36, topR - 0.02, topR - 0.26, 96);
export const yawPinionRadius = pitchRadius(YAW.teeth + YAW.pinion, YAW.module);
export const yawPinion = () => at(upright(externalGear(YAW.pinion, YAW.module, 0.18, 0)), 0, 0.1, 0);
export const yawMotor = () => merge([tubeY(0.2, 0.52, 0.16, 0, 24), tubeY(0.52, 0.95, 0.2, 0, 24), tubeY(0.95, 1.4, 0.15, 0, 24)]);

// Base de la torre.
export const converter = () => merge([box(2.4, 2.1, 0.75), ...[-0.9, -0.3, 0.3, 0.9].map((x) => box(0.54, 1.9, 0.02, x, 0, 0.385))]);
export const transformer = () => merge([
  box(1.9, 0.16, 0.9, 0, -0.82, 0), box(1.9, 0.18, 0.5, 0, 0.72, 0), box(1.9, 0.18, 0.5, 0, -0.62, 0), ...[-0.62, 0, 0.62].map((x) => tubeAt(x, 0.17)),
]);
const tubeAt = (x: number, r: number) => at(tubeY(-0.6, 0.7, r), x, 0, 0);
export const transformerCoils = () => merge([-0.62, 0, 0.62].map((x) => at(tubeY(-0.48, 0.55, 0.29, 0.18, 40), x, 0, 0)));
export const foundation = () => revolveY([[0, -2.6], [10, -2.6], [10, -1.9], [3.5, -0.6], [3.5, 0.02], [0, 0.02]], 96);
export const towerDetails = () => {
  const R = towerSections[0].outerRadius;
  const steps = [0, 1, 2, 3, 4].map((i) => box(0.3, 0.05, 1.1, -R - 0.75 - i * 0.28, 1.55 - i * 0.33, 0));
  const rails = [-0.55, 0.55].map((z) => at(box(1.95, 0.18, 0.05), -R - 1.38, 0.86, z, 0, 0, Math.atan2(0.33, 0.28)));
  return merge([...rails, box(0.12, 2.1, 0.9, -R + 0.02, 2.75, 0), box(1.1, 0.07, 1.4, -R - 0.35, 1.65, 0), ...steps]);
};
export const towerFlanges = (h: number, r: number) => tubeY(h - 0.09, h + 0.09, r + 0.045, r - 0.12, 96);
