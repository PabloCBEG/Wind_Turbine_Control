import { describe, expect, it } from 'vitest';
import { summarize, toCsv, runScenario } from '../src/engine/experiment';
import { Simulation } from '../src/engine/simulation';
import { DEG } from '../src/model/turbine';

describe('dinámica y control', () => {
  const step = (dt: number) => { const s = new Simulation({ wind: 12 }); s.set({ wind: 14 }); let peak = 0; for (let i = 0; i < 40 / dt; i++) { s.step(dt); peak = Math.max(peak, s.omega); } return { s, peak }; };
  it('da el mismo resultado con la mitad de paso de cálculo', () => {
    const a = step(0.02), b = step(0.01);
    expect(Math.abs(a.peak / b.peak - 1)).toBeLessThan(0.001);
    expect(Math.abs(a.s.omega / b.s.omega - 1)).toBeLessThan(0.0005);
    expect(Math.abs(a.s.controller.pitch - b.s.controller.pitch)).toBeLessThan(0.02 * DEG);
  });
  it('la energía captada se reparte entre generador, pérdidas y energía almacenada', () => {
    const { energy: e } = step(0.02).s;
    expect(e.gearbox).toBeGreaterThan(0);
    expect(Math.abs(e.aero - e.generator - e.gearbox - e.damping - e.stored) / e.aero).toBeLessThan(1e-6);
  });
  it('es reproducible', () => { expect(step(0.02).s.sample()).toEqual(step(0.02).s.sample()); });
  it('sin viento no produce y no da valores imposibles', () => {
    const s = new Simulation({ wind: 0 }); s.run(20); const m = s.sample();
    expect(m.electricPower).toBe(0); expect(m.cp).toBeNull(); expect(Object.values(m).some((v) => Number.isNaN(v))).toBe(false);
  });
});

describe('ensayos', () => {
  it('compara, resume y exporta', () => {
    const run = (change: object) => { const g = runScenario({ name: 'x', start: { wind: 5 }, change }); for (;;) { const r = g.next(); if (r.done) return r.value; } };
    const b = run({ wind: 10 }), sum = summarize(b);
    expect(b[0].wind).toBe(5); expect(sum.wind).toBe(10); expect(sum.electricPower / 1e6).toBeGreaterThan(3.2);
    const rows = toCsv([{ name: 'B', samples: b }]).trim().split('\r\n');
    expect(rows).toHaveLength(b.length + 1); expect(new Set(rows.map((r) => r.split(',').length)).size).toBe(1);
  });
});
