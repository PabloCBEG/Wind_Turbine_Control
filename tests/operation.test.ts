import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/engine/simulation';
import { DEG, RPM } from '../src/model/turbine';

describe('modos de operación', () => {
  it('la parada normal descarga y desconecta sin protección; después vuelve a arrancar', () => {
    const s = new Simulation({ wind: 12 }); s.set({ order: 'paro' }); let rate = 0;
    for (let i = 0; i < 4500; i++) { const p = s.controller.pitch; s.step(); rate = Math.max(rate, s.controller.pitch - p); }
    expect(s.trip).toBeNull(); expect(rate / 0.02 / DEG).toBeLessThan(2.001);
    expect(s.sample().status).toBe('parado'); expect(s.sample().generator.breaker).toBe('abierto');
    s.set({ order: 'marcha' }); s.step(); expect(s.sample().status).toBe('arrancando'); s.run(200);
    expect(s.sample().electricPower / 5e6).toBeGreaterThan(0.95);
  });
  it('la emergencia frena antes, queda enclavada y exige rearmar', () => {
    const time = (order: 'paro' | 'emergencia') => { const s = new Simulation({ wind: 12 }); s.set({ order }); let n = 0; while (s.omega / RPM > 1 && n < 9000) { s.step(); n++; } return { s, t: n * 0.02 }; };
    const a = time('paro'), b = time('emergencia');
    expect(b.t).toBeLessThan(a.t); expect(b.s.trip).toBe('emergencia'); expect(b.s.canRearm).toBe(false);
    b.s.set({ order: 'marcha' }); b.s.run(30); expect(b.s.trip).toBe('emergencia'); expect(b.s.omega).toBeLessThan(0.02);
    const e = b.s.energy; expect(e.brake).toBeGreaterThan(0);
    expect(Math.abs(e.aero - e.generator - e.gearbox - e.damping - e.brake - e.stored) / e.brake).toBeLessThan(0.01);
    b.s.rearm(); expect(b.s.trip).toBeNull(); b.s.run(200); expect(b.s.sample().status).not.toBe('parada');
  });
  it('empieza parada si la orden inicial es paro', () => { const s = new Simulation({ order: 'paro' }); s.run(20); expect(s.sample().status).toBe('parado'); });
});
