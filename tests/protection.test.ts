import { describe, expect, it } from 'vitest';
import { GUST_TIME, gustSpeed, Simulation } from '../src/engine/simulation';
import { CONTROL, RPM } from '../src/model/turbine';

describe('control en situaciones extremas y protecciones', () => {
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
});
