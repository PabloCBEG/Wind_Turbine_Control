import { describe, expect, it } from 'vitest';
import { compensated, DAMPING, gearboxLoss, resisting, STIFFNESS } from '../src/engine/drivetrain';
import { generatorTorque } from '../src/engine/control';
import { generator, synchronousSpeed } from '../src/engine/generator';
import { DEFAULTS, powerPoint, Simulation } from '../src/engine/simulation';
import { CONTROL, GENERATOR, NREL } from '../src/model/turbine';

const rated = () => generator(compensated(generatorTorque(CONTROL.ratedSpeed), 97), CONTROL.ratedSpeed);

describe('generador DFIG', () => {
  it('cierra el balance de potencia a cualquier velocidad y par', () => {
    for (const speed of [72, 90, synchronousSpeed, 115, CONTROL.ratedSpeed]) for (const torque of [2000, 15000, 42000]) {
      const g = generator(torque, speed), l = g.losses;
      expect(g.mechanical - g.gridPower - l.windage - l.statorCopper - l.rotorCopper - l.iron - l.converter).toBeCloseTo(0, 3);
    }
  });
  it('la potencia del rotor es la del entrehierro por el deslizamiento, menos su cobre', () => {
    for (const speed of [72, 90, 115, CONTROL.ratedSpeed]) { const g = generator(20000, speed); expect(g.rotorPower / (-g.slip * g.airGap - g.losses.rotorCopper)).toBeCloseTo(1, 9); }
  });
  it('por debajo de la velocidad del campo el rotor absorbe potencia y por encima la entrega', () => {
    expect(generator(10000, 80).rotorPower).toBeLessThan(0);
    const g = rated(); expect(g.rotorPower).toBeGreaterThan(0); expect(g.slip).toBeCloseTo(-0.1737, 4); expect(g.rotorFrequency).toBeCloseTo(8.685, 2);
  });
  it('a velocidad síncrona el rotor recibe corriente continua y solo cubre su cobre', () => {
    const g = generator(20000, synchronousSpeed); expect(g.rotorFrequency).toBeCloseTo(0, 9); expect(g.rotorPower).toBeCloseTo(-g.losses.rotorCopper, 3);
  });
  it('a nominal entrega 5 MW y el convertidor maneja menos del 20 %', () => {
    const g = rated(); expect(g.gridPower / 5e6).toBeCloseTo(1, 3); expect(g.rotorPower / g.gridPower).toBeLessThan(0.2);
    expect(g.statorCurrent * Math.sqrt(3) * GENERATOR.statorVoltage).toBeCloseTo(g.statorPower, 0);
  });
  it('más resistencia, menos potencia entregada', () => { expect(generator(42000, 122, 3).gridPower).toBeLessThan(generator(42000, 122).gridPower); });
});

describe('transmisión', () => {
  it('compensar las pérdidas deja al rotor frente al par que pide la ley de NREL', () => {
    for (const q of [3000, 20000, 43000]) expect(resisting(q, 97) / (q * 97)).toBeCloseTo(1, 9);
    expect(gearboxLoss(1000, 0)).toBe(1000); // parada, el rozamiento retiene
  });
  it('el eje se retuerce Q/K en equilibrio y oscila a la frecuencia propia de torsión', () => {
    const s = new Simulation({ wind: 15, shear: 0 }); s.run(5);
    expect(s.twist * STIFFNESS / (generatorTorque(s.generatorSpeed) * 97)).toBeCloseTo(1, 1);
    const Jg = NREL.generatorInertia * 97 ** 2, Jr = NREL.drivetrainInertia - Jg, mu = (Jr * Jg) / (Jr + Jg), f = Math.sqrt(STIFFNESS / mu) / 2 / Math.PI;
    s.twist += 5e-4; // golpe de torsión: se miden los pasos por cero de la velocidad relativa
    const times: number[] = []; let last = s.omega - s.omegaGen;
    for (let i = 0; i < 100; i++) { s.step(); const d = s.omega - s.omegaGen; if (d * last < 0) times.push(s.time - 0.02 * (d / (d - last))); last = d; }
    const measured = (times.length - 1) / 2 / (times.at(-1)! - times[0]);
    const zeta = DAMPING / 2 / Math.sqrt(STIFFNESS * mu);
    expect(measured / (f * Math.sqrt(1 - zeta * zeta))).toBeCloseTo(1, 1);
  });
  it('con otra relación de multiplicación el generador mantiene su velocidad y cambia la del rotor', () => {
    const a = powerPoint({ ...DEFAULTS, wind: 15 }), b = powerPoint({ ...DEFAULTS, wind: 15, gearRatio: 110 });
    expect((b.omega * 110) / (a.omega * 97)).toBeCloseTo(1, 6);
  });
  it('más inercia del rotor, respuesta más lenta', () => {
    const run = (rotorInertia: number) => { const s = new Simulation({ wind: 7, rotorInertia }); s.set({ wind: 10 }); s.run(12); return s.omega; };
    expect(run(2)).toBeLessThan(run(1));
  });
});
