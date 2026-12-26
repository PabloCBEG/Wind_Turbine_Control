import { describe, expect, it } from 'vitest';
import { Simulation, type Fault } from '../src/engine/simulation';
import { TOWER_FREQUENCY } from '../src/engine/tower';
import { averaged, fluctuation, sigma } from '../src/engine/turbulence';
import { RPM, THERMAL } from '../src/model/turbine';

const broken = (fault: Fault, wind: number, seconds: number, dt?: number) => { const s = new Simulation({ wind }); s.set({ fault }); s.run(seconds, dt); return s; };
const codes = (s: Simulation, kind: string) => s.monitor.log.filter((e) => e.kind === kind).map((e) => e.code);

describe('turbulencia', () => {
  it('tiene media nula y la varianza prevista tras promediar en el rotor', () => {
    let sum = 0, square = 0; const n = 40000;
    for (let i = 0; i < n; i++) { const u = fluctuation(i * 5); sum += u; square += u * u; }
    expect(Math.abs(sum / n)).toBeLessThan(0.03); expect(square / n).toBeCloseTo(averaged, 1); expect(averaged).toBeLessThan(1);
    expect(sigma(0.16, 15)).toBeCloseTo(2.696, 3);
  });
  it('el viento es continuo, reproducible y no negativo, y con calma no hay remolinos', () => {
    const a = new Simulation({ wind: 18, turbulence: 0.2 }), b = new Simulation({ wind: 18, turbulence: 0.2 }); let last = a.windAt(0);
    for (let i = 0; i < 1000; i++) { a.step(); b.step(); const w = a.windAt(a.time); expect(Math.abs(w - last)).toBeLessThan(0.2); last = w; }
    expect(a.sample()).toEqual(b.sample()); expect(new Simulation({ wind: 0, turbulence: 0.2 }).windAt(0)).toBe(0);
  });
});

describe('torre y temperaturas', () => {
  it('la frecuencia propia calculada es la que aparece al simular', () => {
    expect(TOWER_FREQUENCY).toBeGreaterThan(0.3); expect(TOWER_FREQUENCY).toBeLessThan(0.36);
    const s = new Simulation({ wind: 0 }); s.sway = 0.1; const up: number[] = []; let last = s.sway;
    for (let i = 0; i < 1000; i++) { s.step(); if (last < 0 && s.sway >= 0) up.push(s.time); last = s.sway; }
    expect((up.length - 1) / (up.at(-1)! - up[0])).toBeCloseTo(TOWER_FREQUENCY, 2);
  });
  it('sana y en régimen estable las temperaturas no se mueven ni hay avisos', () => {
    const s = new Simulation({ wind: 14 }), { oil, winding } = s; s.run(60);
    expect(Math.abs(s.oil - oil)).toBeLessThan(0.5); expect(Math.abs(s.winding - winding)).toBeLessThan(0.5); expect(s.monitor.active).toEqual([]);
    expect(oil).toBeGreaterThan(55); expect(winding).toBeLessThan(100);
  });
});

describe('averías', () => {
  it('un arranque y una subida de viento no dan falsos avisos', () => {
    const a = new Simulation({ wind: 9, order: 'paro' }); a.set({ order: 'marcha' }); a.run(200); a.set({ wind: 13 }); a.run(60); // un salto instantáneo mayor sí pasa del 110 % de la velocidad
    expect(codes(a, 'aviso')).toEqual([]); expect(a.sample().production).not.toBeNull();
  });
  it('la turbulencia no da falsos avisos', () => {
    const b = new Simulation({ wind: 9, turbulence: 0.16 }); b.run(200); expect(codes(b, 'aviso')).toEqual([]);
  });
  it('sin refrigeración, avisa antes de parar', () => {
    const s = new Simulation({ wind: 13 }); s.oil = 72; s.set({ fault: 'multiplicadora' }); s.run(260);
    expect(s.trip).toBe('aceite'); const at = (k: string) => s.monitor.log.find((e) => e.kind === k && e.code === 'aceite')!.time;
    expect(at('parada') - at('aviso')).toBeGreaterThan(60); expect(s.oil).toBeGreaterThan(THERMAL.oil.warning); expect(s.canRearm).toBe(false);
  });
  it('la veleta desviada engaña al control y solo se nota en la producción', () => {
    const s = broken('veleta', 8, 170), m = s.sample();
    expect(Math.abs(m.measuredYaw)).toBeLessThan(1); expect(m.heading - m.direction).toBeLessThan(-24);
    expect(s.trip).toBeNull(); expect(m.alarms).toEqual(['produccion']);
  });
  it('sin red el rotor se acelera un momento, para y no rearma hasta que vuelve', () => {
    const s = new Simulation({ wind: 14 }); s.set({ fault: 'red' }); let peak = 0;
    for (let i = 0; i < 2500; i++) { s.step(); peak = Math.max(peak, s.omega / RPM); }
    expect(s.trip).toBe('red'); expect(peak).toBeGreaterThan(12.4); expect(peak).toBeLessThan(16); expect(s.sample().generator.breaker).toBe('abierto');
    expect(s.canRearm).toBe(false); s.set({ fault: null }); expect(s.canRearm).toBe(true);
  });
  it('una pala bloqueada pasa inadvertida con poco viento y para la turbina al subir', () => {
    const s = broken('pala', 9, 20); expect(s.trip).toBeNull(); s.set({ wind: 15 }); s.run(40);
    expect(s.trip).toBe('paso'); expect(codes(s, 'aviso')).toContain('paso'); const p = s.sample().pitches; expect(p[0]).toBeLessThan(0.01); expect(p[1]).toBeGreaterThan(1.5);
    expect(s.omega / RPM).toBeLessThan(6); // dos palas bastan para frenar
  });
});
