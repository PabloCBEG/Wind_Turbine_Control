import { describe, expect, it } from 'vitest';
import { runScenario, summarize } from '../src/engine/experiment';
import { Simulation, type Inputs } from '../src/engine/simulation';
import { CONTROL } from '../src/model/turbine';

const run = (start: Partial<Inputs>, change: Partial<Inputs>, duration?: number) => { const g = runScenario({ name: 'x', start, change, duration }); for (;;) { const r = g.next(); if (r.done) return r.value; } };

describe('ajuste de los controladores', () => {
  it('con las ganancias de NREL se estabiliza; con Ki muy alto oscila más', () => {
    const base = summarize(run({ wind: 14 }, { wind: 16 })), high = summarize(run({ wind: 14, ki: 8 }, { wind: 16 }));
    expect(base.settling).not.toBeNull(); expect(high.overshoot).toBeGreaterThan(0);
    expect(high.settling === null || high.settling > base.settling!).toBe(true);
  });
  it('sin integral queda un error permanente de velocidad', () => {
    const s = new Simulation({ wind: 16, kp: 3, ki: 0 }); s.run(80); expect(s.trip).toBeNull(); expect(s.generatorSpeed / CONTROL.ratedSpeed).toBeGreaterThan(1.02);
  });
  it('un par mal ajustado reduce el Cp', () => {
    const cp = (torqueGain: number) => { const s = new Simulation({ wind: 8, torqueGain }); s.run(20); return s.sample().cp!; };
    expect(cp(1)).toBeGreaterThan(cp(2)); expect(cp(1)).toBeGreaterThan(cp(0.5));
  });
});
