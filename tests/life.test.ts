import { describe, expect, it } from 'vitest';
import { bestAge, evaluate, UPKEEP } from '../src/engine/maintenance';
import { combine, equivalentLoad, lifeFactor, rainflow } from '../src/engine/fatigue';
import { runScenario, summarize } from '../src/engine/experiment';
import { CHANGE_AT, type Scenario } from '../src/engine/protocol';
import { DEFAULTS, powerPoint, Simulation, steadyState, type Inputs, type Sample } from '../src/engine/simulation';
import { near, spectrum } from '../src/engine/spectrum';
import { FLAP, flapFrequency } from '../src/engine/structure';

describe('fatiga', () => {
  it('cuenta los ciclos del ejemplo de la norma ASTM E1049', () => {
    const total: Record<number, number> = {};
    for (const c of rainflow([-2, 1, -3, 5, -1, 3, -4, 4, -2])) total[c.range] = (total[c.range] ?? 0) + c.count;
    expect(total).toEqual({ 3: 0.5, 4: 1.5, 6: 0.5, 8: 1, 9: 0.5 });
  });
  it('un seno de 1 Hz da su propia amplitud completa y una señal constante, cero', () => {
    const x = Array.from({ length: 6001 }, (_, i) => 3 * Math.sin((2 * Math.PI * i) / 100));
    expect(equivalentLoad(x, 60, 10)).toBeCloseTo(6, 1); expect(equivalentLoad(x, 60, 4)).toBeCloseTo(6, 1); expect(equivalentLoad([5, 5, 5], 3, 10)).toBe(0);
  });
  it('combinar casos iguales no cambia la carga y el daño sigue la ley de potencia', () => {
    expect(combine([{ load: 2, hours: 10 }, { load: 2, hours: 500 }], 10)).toBeCloseTo(2, 9);
    expect(combine([{ load: 1, hours: 1 }, { load: 0, hours: 1 }], 4)).toBeCloseTo(0.5 ** 0.25, 9); expect(lifeFactor(1, 1.1, 10)).toBeCloseTo(0.386, 3);
  });
});

describe('vibración', () => {
  it('el espectro devuelve la frecuencia y la amplitud de cada seno', () => {
    const s = spectrum(Array.from({ length: 600 }, (_, i) => 7 + 2 * Math.sin(2 * Math.PI * 0.2 * i * 0.1) + 0.5 * Math.sin(2 * Math.PI * 0.6 * i * 0.1)), 0.1, 1.5);
    expect(near(s, 0.2)).toBeCloseTo(2, 2); expect(near(s, 0.6)).toBeCloseTo(0.5, 2); expect(near(s, 1.2)).toBeLessThan(0.01);
  });
  it('en marcha, la góndola vibra al paso de las tres palas y cada pala una vez por vuelta', () => {
    const s = new Simulation({ wind: 14 }), a: number[] = [], b: number[] = []; s.run(60);
    for (let i = 0; i < 600; i++) { s.run(0.1); const x = s.sample(); a.push(x.acceleration); b.push(x.tipDeflection); }
    const turn = s.omega / (2 * Math.PI), tower = spectrum(a, 0.1, 1.5), blade = spectrum(b, 0.1, 1.5);
    expect(near(tower, 3 * turn)).toBeGreaterThan(5 * near(tower, turn)); expect(near(blade, turn)).toBeCloseTo(Math.max(...blade.amplitude), 9);
  });
  it('la frecuencia de la pala crece al girar y el paso de 20 ms la resuelve', () => {
    expect(flapFrequency(0)).toBeCloseTo(Math.sqrt(FLAP.stiffness / FLAP.mass) / (2 * Math.PI), 9);
    expect(flapFrequency(0)).toBeGreaterThan(0.6); expect(flapFrequency(1.267)).toBeGreaterThan(flapFrequency(0)); expect(flapFrequency(1.267) * 0.02).toBeLessThan(0.05);
  });
  it('empieza en equilibrio: sin gradiente de viento la pala no se mueve', () => {
    const s = new Simulation({ wind: 10, shear: 0 }), at = s.sample().flap[0]; let low = at, high = at;
    for (let i = 0; i < 100; i++) { s.run(0.1); low = Math.min(low, s.flap[0]); high = Math.max(high, s.flap[0]); }
    expect(high - low).toBeLessThan(0.25 * at);
  });
});

const simulate = (sc: Scenario) => { const g = runScenario(sc); let r = g.next(); while (!r.done) r = g.next(); return summarize(r.value as Sample[]); };
describe('recorte de empuje', () => {
  const at = (wind: number, shaving: number): Inputs => ({ ...DEFAULTS, wind, shaving });
  it('sin recorte no cambia nada, y lejos del viento nominal tampoco', () => {
    for (const w of [6, 20]) expect(steadyState(at(w, 0.15))).toEqual(steadyState(at(w, 0)));
  });
  it('baja el empuje lo pedido, cuesta potencia cerca del nominal y no la aumenta en ningún viento', () => {
    const thrust = (s: number) => { const x = new Simulation(at(11.4, s)); x.run(60); let t = 0; for (let i = 0; i < 100; i++) { x.run(0.1); t += x.sample().thrust / 100; } return t; };
    expect(thrust(0.15) / thrust(0)).toBeGreaterThan(0.8); expect(thrust(0.15) / thrust(0)).toBeLessThan(0.9);
    for (let w = 5; w <= 25; w += 1) expect(powerPoint(at(w, 0.15)).electric, `${w}`).toBeLessThanOrEqual(powerPoint(at(w, 0)).electric * 1.0001);
    expect(powerPoint(at(16, 0.15)).electric).toBeGreaterThan(4.99e6);
  });
  it('con turbulencia la pala se dobla menos y la turbina no se para', () => {
    const run = (shaving: number) => simulate({ name: '', start: { wind: 9, turbulence: 0.14, shaving }, change: {}, duration: CHANGE_AT + 60 }), a = run(0), b = run(0.2);
    expect(b.tipMax).toBeLessThan(a.tipMax - 0.5); expect(b.tripped).toBe(false); expect(b.bladeFatigue).toBeLessThan(0.9 * a.bladeFatigue); expect(b.towerFatigue).toBeLessThan(a.towerFatigue);
    // El comparador del panel Vida simula 17 m/s una sola vez porque ahí el recorte no actúa.
    const c = (shaving: number) => simulate({ name: '', start: { wind: 17, turbulence: 0.14, shaving }, change: {}, duration: CHANGE_AT + 30 }); expect(c(0.2)).toEqual(c(0));
  });
});

describe('mantenimiento', () => {
  const u = { ...UPKEEP, power: 1.67e6 };
  it('esperar a la avería: una sustitución por vida media', () => {
    const o = evaluate('averia', u), cycle = u.life + u.failureDays / 365.25;
    expect(o.failures).toBeCloseTo(10 / cycle, 9); expect(o.cost).toBeCloseTo((230e3 + 1.67 * 24 * 40 * 60) / cycle, 3); expect(o.availability).toBeCloseTo(u.life / cycle, 9);
  });
  it('una edad de cambio muy alta equivale a esperar a la avería', () => { expect(evaluate('edad', { ...u, age: 80 }).cost / evaluate('averia', u).cost).toBeCloseTo(1, 3); });
  it('con averías al azar la edad fija nunca compensa', () => { for (const age of [2, 8, 20]) expect(evaluate('edad', { ...u, wear: 1, age }).cost).toBeGreaterThan(evaluate('averia', u).cost); });
  it('con desgaste marcado y sorpresas caras existe una edad óptima que mejora esperar', () => {
    const v = { ...u, wear: 5, failureDays: 200 }, age = bestAge(v);
    expect(age).toBeGreaterThan(3); expect(age).toBeLessThan(20); expect(evaluate('edad', { ...v, age }).cost).toBeLessThan(evaluate('averia', v).cost);
  });
  it('vigilar cuesta menos cuanto más detecta', () => { const c = [0, 0.5, 0.9].map((detection) => evaluate('estado', { ...u, detection }).cost); expect(c[0]).toBeCloseTo(evaluate('averia', u).cost, 6); expect(c[2]).toBeLessThan(c[1]); expect(c[1]).toBeLessThan(c[0]); });
});
