import { describe, expect, it } from 'vitest';
import { Electrical, transformer } from '../src/engine/electrical';
import { generator, synchronousSpeed } from '../src/engine/generator';
import { POWER_ELECTRONICS, TRANSFORMER } from '../src/model/turbine';

const settled = (torque: number, speed: number, reactive = 0) => { const e = new Electrical(); e.settle(torque, speed, reactive); return e; };

describe('modelo dinámico del DFIG', () => {
  it('en régimen permanente coincide con el circuito equivalente al 2 %', () => {
    for (const speed of [72, 90, synchronousSpeed, 122.9]) for (const [torque, reactive] of [[4000, 0], [20000, 1e6], [42000, -1e6], [42000, 0]]) {
      const e = settled(15000, speed); // parte de otro punto
      for (let i = 0; i < 60; i++) e.step(0.02, speed, { torque, reactive, enable: true });
      const a = e.sample, b = generator(torque, speed, 1, reactive), tag = `${speed} rad/s, ${torque} N·m, ${reactive} var`;
      for (const k of ['statorCurrent', 'rotorCurrent', 'statorPower', 'gridPower', 'airGap'] as const) expect(Math.abs(a[k] / b[k] - 1), `${k}: ${tag}`).toBeLessThan(0.02);
      expect(Math.abs(a.rotorPower - b.rotorPower), tag).toBeLessThan(0.02 * b.gridPower);
      expect(Math.abs(a.reactive - b.reactive), tag).toBeLessThan(2e4);
      expect(Math.abs(a.dcVoltage / POWER_ELECTRONICS.dcVoltage - 1), tag).toBeLessThan(0.005);
    }
  });
  it('sigue un escalón de par y de reactiva en menos de 0,1 s y el bus se recupera', () => {
    const e = settled(20000, 115); let low = 9e9, high = 0;
    for (let i = 0; i < 5; i++) { e.step(0.02, 115, { torque: 40000, reactive: 1e6, enable: true }); low = Math.min(low, ...e.scope().dc); high = Math.max(high, ...e.scope().dc); }
    const t = e.step(0.02, 115, { torque: 40000, reactive: 1e6, enable: true });
    expect(Math.abs(t / 40000 - 1)).toBeLessThan(0.1); expect(Math.abs(e.sample.reactive / 1e6 - 1)).toBeLessThan(0.1);
    expect(high - low).toBeGreaterThan(1); expect(low).toBeGreaterThan(1300); expect(high).toBeLessThan(1700);
  });
  it('magnetiza, iguala la tensión y conecta sin golpe de corriente', () => {
    const e = new Electrical(), order = { torque: 0, reactive: 0, enable: true }; let peak = 0, seen = false;
    for (let i = 0; i < 120; i++) {
      e.step(0.02, 72, order); const s = e.sample; seen ||= s.breaker === 'magnetizando';
      if (s.breaker === 'magnetizando') expect(s.gridPower).toBe(0);
      peak = Math.max(peak, ...e.scope().stator.flat().map(Math.abs));
    }
    expect(seen).toBe(true); expect(e.sample.breaker).toBe('cerrado');
    expect(peak).toBeLessThan(0.05 * 3038 * Math.SQRT2);
    for (let i = 0; i < 20; i++) e.step(0.02, 72, { ...order, enable: false });
    expect(e.sample.breaker).toBe('abierto');
  });
  it('recorta la reactiva cuando la corriente llega a su máximo, sin tocar la activa', () => {
    const a = generator(42000, 122.9, 1, 2e6), b = generator(42000, 122.9, 1, 0);
    expect(a.reactiveLimited).toBe(true); expect(a.reactive).toBeLessThan(2e6); expect(a.reactive).toBeGreaterThan(5e5);
    expect(a.airGap).toBeCloseTo(b.airGap, 3); expect(generator(10000, 90, 1, 1e6).reactiveLimited).toBe(false);
  });
  it('las ondas son trifásicas, de 50 Hz y con el valor eficaz indicado', () => {
    const e = settled(30000, 115, 0), w = e.scope(), s = e.sample;
    w.t.forEach((_, i) => expect(Math.abs(w.stator[0][i] + w.stator[1][i] + w.stator[2][i])).toBeLessThan(1e-6));
    const rms = Math.sqrt(w.stator[0].slice(-100).reduce((t, v) => t + v * v, 0) / 100);
    expect(rms / s.statorCurrent).toBeCloseTo(1, 1);
    const crossings = w.voltage[0].filter((v, i) => i && v > 0 && w.voltage[0][i - 1] <= 0).length; expect(crossings).toBe(5);
  });
  it('el transformador pierde en torno a un 0,7 % a plena carga', () => {
    const t = transformer(5e6, 0, TRANSFORMER); expect(t.losses / 5e6).toBeCloseTo(0.007, 4); expect(t.reactive).toBeCloseTo(-0.3e6, 0);
  });
});
