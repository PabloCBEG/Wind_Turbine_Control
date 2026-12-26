import { describe, expect, it } from 'vitest';
import { summarize, toCsv, runScenario } from '../src/engine/experiment';
import { GUST_TIME, gustSpeed, Simulation } from '../src/engine/simulation';
import { CONTROL, DEG, RPM } from '../src/model/turbine';

describe('dinámica y control', () => {
  const step = (dt: number) => { const s = new Simulation({ wind: 12 }); s.set({ wind: 14 }); let peak = 0; for (let i = 0; i < 40 / dt; i++) { s.step(dt); peak = Math.max(peak, s.omega); } return { s, peak }; };
  it('da el mismo resultado con la mitad de paso de cálculo', () => {
    const a = step(0.02), b = step(0.01);
    expect(Math.abs(a.peak / b.peak - 1)).toBeLessThan(0.001);
    expect(Math.abs(a.s.omega / b.s.omega - 1)).toBeLessThan(0.0005);
    expect(Math.abs(a.s.controller.pitch - b.s.controller.pitch)).toBeLessThan(0.02 * DEG);
  });
  it('la energía captada se reparte exactamente entre generador y energía de giro', () => {
    const { energy: e } = step(0.02).s;
    expect(Math.abs(e.aero - e.generator - e.kinetic) / e.aero).toBeLessThan(1e-6);
  });
  it('es reproducible', () => { expect(step(0.02).s.sample()).toEqual(step(0.02).s.sample()); });
  it('soporta la ráfaga de IEC sin disparar la protección', () => {
    expect(gustSpeed(11.4, GUST_TIME / 2)).toBeGreaterThan(14); expect(gustSpeed(11.4, 2)).toBeLessThan(11.4); expect(gustSpeed(11.4, 20)).toBe(11.4);
    for (const wind of [11.4, 20, 24]) { const s = new Simulation({ wind }); s.gust(); s.run(40); expect(s.trip, `a ${wind} m/s`).toBeNull(); }
  });
  it('respeta la velocidad máxima de paso y los topes de par', () => {
    const s = new Simulation({ wind: 10 }); s.set({ wind: 24 });
    for (let i = 0; i < 1000; i++) {
      const { pitch, torque } = s.controller; s.step();
      if (!s.trip) expect(Math.abs(s.controller.torque - torque)).toBeLessThanOrEqual(CONTROL.maxTorqueRate * 0.02 + 1e-6);
      expect(Math.abs(s.controller.pitch - pitch)).toBeLessThanOrEqual(CONTROL.maxPitchRate * 0.02 + 1e-9);
      expect(s.controller.torque).toBeLessThanOrEqual(CONTROL.maxTorque);
    }
  });
  it('con el paso bloqueado y viento fuerte se embala, dispara, para y puede volver a arrancar', () => {
    const s = new Simulation({ wind: 14 }); s.set({ autoPitch: false, pitch: 0 }); s.run(30);
    expect(s.trip).toBe('sobrevelocidad'); s.run(20);
    expect(s.omega / RPM).toBeLessThan(0.5); expect(s.sample().electricPower).toBe(0);
    s.set({ autoPitch: true }); s.rearm(); s.run(150);
    expect(s.trip).toBeNull(); expect(s.sample().electricPower / 5e6).toBeCloseTo(1, 1);
  });
  it('se para con viento medio por encima de 25 m/s y solo arranca cuando baja', () => {
    const s = new Simulation({ wind: 20 }); s.set({ wind: 30 }); s.run(60);
    expect(s.trip).toBe('viento'); expect(s.canRearm).toBe(false); s.rearm(); expect(s.trip).toBe('viento');
    s.set({ wind: 9 }); s.run(40); expect(s.canRearm).toBe(true); s.rearm(); s.run(200);
    expect(s.sample().status).toBe('parcial');
  });
  it('duplicar el viento hasta 24 m/s no dispara la protección', () => {
    const s = new Simulation({ wind: 12 }); s.set({ wind: 24 }); s.run(40);
    expect(s.trip).toBeNull(); expect(s.windAt(s.time)).toBe(24);
  });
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
