import { describe, expect, it } from 'vitest';
import { annual, below, gamma, HOURS, scale } from '../src/engine/annual';
import type { CurvePoint } from '../src/engine/protocol';
import { DEFAULTS, powerPoint, Simulation } from '../src/engine/simulation';
import { beamRadius, bendBlade, loadAlong, towerStress } from '../src/engine/structure';
import { NREL, towerSections } from '../src/model/turbine';

describe('flexión de la pala', () => {
  it('sin giro, el momento es el de una viga en voladizo', () => {
    const q = 1000, b = bendBlade(beamRadius.map(() => q), 0, 0), L = 61.5;
    expect(b.moment[0] / ((q * L * L) / 2)).toBeCloseTo(1, 3); expect(b.moment[30] / ((q * (L / 2) ** 2) / 2)).toBeCloseTo(1, 2);
    expect(b.moment.at(-1)).toBe(0); expect(b.deflection[0]).toBe(0);
  });
  it('es lineal con la carga y el giro la endereza', () => {
    const q = beamRadius.map((r) => 60 * r), one = bendBlade(q, 0, 0).deflection.at(-1)!;
    expect(bendBlade(q.map((v) => 2 * v), 0, 0).deflection.at(-1)! / one).toBeCloseTo(2, 6);
    const flat = (w: number) => bendBlade(q, w, 0).deflection.at(-1)! - bendBlade(q.map(() => 0), w, 0).deflection.at(-1)!; // sin la parte debida a la conicidad
    expect(flat(1.267)).toBeLessThan(one); expect(flat(1.267)).toBeGreaterThan(0.6 * one);
  });
  it('la punta se desplaza entre 5 y 6 m a viento nominal, y menos con cualquier otro', () => {
    const tip = (wind: number) => { const s = new Simulation({ wind }); let t = 0; for (let i = 0; i < 25; i++) { s.run(0.2); t += s.sample().tipDeflection / 25; } return t; };
    const rated = tip(11.4); expect(rated).toBeGreaterThan(4.8); expect(rated).toBeLessThan(6.2); expect(tip(8)).toBeLessThan(rated); expect(tip(16)).toBeLessThan(rated);
  });
  it('el momento en la raíz cuadra con el de la aerodinámica cuando no hay giro', () => {
    const s = new Simulation({ wind: 11 }), m = s.sample();
    expect(bendBlade(loadAlong(s.sections()[0]), 0, 0).moment[0] / m.bending).toBeCloseTo(1, 1);
  });
  it('la tensión en la torre coincide con la de un tubo de pared delgada', () => {
    const { outerRadius: R, thickness: t } = towerSections[0], M = 6e7;
    expect(towerStress(M) / (M / (Math.PI * (R - t / 2) ** 2 * t))).toBeCloseTo(1, 1); expect(NREL.beam.length).toBe(49);
  });
});

describe('energía de un año', () => {
  it('Weibull reparte todas las horas y conserva la media', () => {
    expect(gamma(5)).toBeCloseTo(24, 8); expect(gamma(1.5)).toBeCloseTo(Math.sqrt(Math.PI) / 2, 10);
    const s = { mean: 7.5, shape: 2.2, losses: 0 }; let mean = 0;
    for (let v = 0; v < 60; v += 0.01) mean += (v + 0.005) * (below(v + 0.01, s) - below(v, s));
    expect(mean).toBeCloseTo(7.5, 3); expect(scale(s)).toBeGreaterThan(7.5);
  });
  it('una máquina siempre a plena potencia tiene factor de capacidad 1', () => {
    const flat = [0, 60].map((wind) => ({ wind, electric: 5e6 })) as CurvePoint[], a = annual(flat, { mean: 7, shape: 2, losses: 0 }, 5e6);
    expect(a.capacity).toBeCloseTo(1, 4); expect(a.bins.reduce((t, b) => t + b.hours, 0)).toBeCloseTo(HOURS, 0);
    expect(annual(flat, { mean: 7, shape: 2, losses: 0.2 }, 5e6).capacity).toBeCloseTo(0.8, 4);
  });
  it('lo que afirman las lecciones: un 10 % más de viento da cerca de un 20 % más de energía', () => {
    const curve: CurvePoint[] = []; for (let v = 3; v <= 25; v += 1) curve.push(powerPoint({ ...DEFAULTS, wind: v }));
    const net = (mean: number) => annual(curve, { mean, shape: 2, losses: 0.1 }, 5e6);
    expect(net(7.7).net / net(7).net).toBeGreaterThan(1.16); expect(net(7.7).net / net(7).net).toBeLessThan(1.22);
    expect(1 - below(12, { mean: 8.5, shape: 2, losses: 0 })).toBeLessThan(0.25); expect(net(7.5).capacity).toBeGreaterThan(0.3); expect(net(7.5).capacity).toBeLessThan(0.38);
  });
});
