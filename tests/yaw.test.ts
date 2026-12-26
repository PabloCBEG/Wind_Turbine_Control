import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/engine/simulation';
import { YAW } from '../src/model/turbine';

describe('orientación', () => {
  it('no se mueve dentro de la banda muerta y corrige fuera de ella a 0,3°/s', () => {
    const s = new Simulation({ wind: 8 }); s.set({ direction: 6 }); s.run(60);
    expect(s.heading).toBe(0); expect(s.yawing).toBe(0);
    s.set({ direction: 20 }); s.run(30); const h = s.heading; expect(s.yawing).toBe(1); s.run(10);
    expect(s.heading - h).toBeCloseTo(YAW.rate * 10, 3); s.run(60);
    expect(Math.abs(s.heading - 20)).toBeLessThanOrEqual(YAW.stop + 0.01); expect(s.yawing).toBe(0);
  });
  it('desalineada produce menos, y con un error medio de más de 45° se para', () => {
    const p = (yaw: number) => { const s = new Simulation({ wind: 8, autoYaw: false, yaw }); s.run(5); return s.sample().electricPower; };
    expect(p(20)).toBeLessThan(p(0)); expect(p(40)).toBeLessThan(0.7 * p(0)); expect(Math.abs(p(20) / p(-20) - 1)).toBeLessThan(0.05);
    const s = new Simulation({ wind: 8, autoYaw: false }); s.set({ direction: 60 }); s.run(120);
    expect(s.trip).toBe('orientacion'); expect(Number.isFinite(s.sample().thrust)).toBe(true);
    s.set({ yaw: 50 }); s.run(180); expect(s.canRearm).toBe(true);
  });
});
