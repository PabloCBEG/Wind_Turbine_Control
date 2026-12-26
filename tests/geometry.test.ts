import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GEARBOX, NREL, hubHeight, towerSections } from '../src/model/turbine';
import { bladeGeometry, bladeSection } from '../src/scene/geometry/blade';
import * as M from '../src/scene/geometry/machinery';
import { hubGeometry, nacelleCover, towerGeometry } from '../src/scene/geometry/solids';

const bounds = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!; };
/** Volumen con signo: positivo si todas las caras miran hacia fuera. */
function volume(g: THREE.BufferGeometry) {
  const n = g.index ? g.toNonIndexed() : g, p = n.getAttribute('position');
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let v = 0;
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); v += a.dot(b.cross(c)) / 6; }
  return v;
}
const within = (value: number, ref: number, tol = 0.01) => expect(Math.abs(value / ref - 1)).toBeLessThan(tol);

describe('dimensiones frente a los datos de NREL (tolerancia del 1 %)', () => {
  it('pala: raíz, punta y cuerda máxima', () => {
    const b = bounds(bladeGeometry());
    within(b.max.y, 63); within(b.min.y, 1.5);
    within(Math.max(...Array.from({ length: 200 }, (_, i) => bladeSection(1.5 + i * 0.3).chord)), 4.652);
  });
  it('la pala pasa por todas las secciones publicadas', () => {
    for (const s of NREL.blade) {
      const m = bladeSection(s.r);
      expect(m.chord).toBeCloseTo(s.chord, 6); expect(m.twist).toBeCloseTo(s.twist, 6);
    }
  });
  it('la raíz de la pala es circular', () => {
    const s = bladeSection(1.5);
    within(s.chord * (Math.max(...s.upper) - Math.min(...s.lower)), 3.542);
  });
  it('torre: altura, diámetros y masa', () => {
    const g = towerGeometry(0, 1), b = bounds(g);
    within(b.max.y, 87.6);
    within(b.max.x * 2, 2 * towerSections[0].outerRadius);
    within(2 * towerSections[0].outerRadius, 6); within(2 * towerSections[10].outerRadius, 3.87);
    const line = NREL.tower.map((s) => s.massPerLength), mass = line.reduce((m, v, i) => m + v * (i === 0 || i === 10 ? 0.5 : 1), 0) * 8.76;
    within(volume(g) * 8500, mass);
  });
  it('altura del buje', () => within(hubHeight, 90));
});

describe('sólidos', () => {
  const solids: [string, () => THREE.BufferGeometry][] = [
    ['pala', bladeGeometry], ['buje', hubGeometry], ['cubierta', nacelleCover], ['cono', M.spinner], ['eje lento', M.mainShaft],
    ['rodamientos', M.mainBearings], ['carcasa multiplicadora', M.gearboxCase], ['corona 1', () => M.ringGear(GEARBOX.stage1)],
    ['corona 2', () => M.ringGear(GEARBOX.stage2)], ['satélite', () => M.planetGear(GEARBOX.stage1)], ['sol', () => M.sunGear(GEARBOX.stage1, 0.5)],
    ['rueda', M.bullGear], ['piñón', M.pinionGear], ['estátor', M.statorCore], ['devanado', M.statorWinding], ['rotor', M.rotorCore],
    ['carcasa generador', M.generatorCase], ['bancada', M.bedplate], ['cimentación', M.foundation], ['corona de orientación', M.yawRing],
  ];
  it.each(solids)('%s: normales hacia fuera y sin valores no finitos', (_, make) => {
    const g = make();
    expect(volume(g)).toBeGreaterThan(0);
    for (const name of ['position', 'normal'] as const) expect(Array.from(g.getAttribute(name).array).every(Number.isFinite)).toBe(true);
  });
  it('las piezas giratorias caben dentro de sus carcasas', () => {
    const cover = bounds(nacelleCover()), gen = bounds(M.generatorCase());
    expect(M.X.generator + gen.max.x).toBeLessThan(cover.max.x);
    expect(bounds(M.rotorCore()).max.y).toBeLessThan(0.45);
  });
});
