import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { PARTS, PART_BY_ID } from '../src/content/parts';

const scene = readFileSync(new URL('../src/scene/Turbine.tsx', import.meta.url), 'utf8');
const used = new Set([...scene.matchAll(/part="([^"]+)"/g)].map((m) => m[1]));

it('cada componente dibujado tiene ficha y cada ficha tiene geometría', () => {
  expect([...used].filter((id) => !PART_BY_ID[id])).toEqual([]);
  expect(PARTS.map((p) => p.id).filter((id) => !used.has(id))).toEqual([]);
});
it('las fichas están completas', () => {
  for (const p of PARTS) { expect(p.what.length).toBeGreaterThan(20); expect(p.how.length).toBeGreaterThan(40); expect(p.data.length).toBeGreaterThan(0); }
});
