import { describe, expect, it } from 'vitest';
import { generatorTorque } from '../src/engine/control';
import { DEFAULTS, powerPoint, Simulation } from '../src/engine/simulation';
import { CONTROL, DEG, NREL } from '../src/model/turbine';
import rosco from './rosco-cp.json' with { type: 'json' };

const N = NREL.gearRatio, R = NREL.tipRadius, A = Math.PI * R * R;
/** Cp de la tabla de ROSCO, interpolado: referencia ajena a nuestra aerodinámica. */
function tableCp(tsr: number, pitch: number) {
  const i = Math.min(rosco.tsr.findLastIndex((v) => v <= tsr), rosco.tsr.length - 2), j = Math.min(rosco.pitch.findLastIndex((v) => v <= pitch), rosco.pitch.length - 2);
  const u = (tsr - rosco.tsr[i]) / (rosco.tsr[i + 1] - rosco.tsr[i]), v = (pitch - rosco.pitch[j]) / (rosco.pitch[j + 1] - rosco.pitch[j]), c = rosco.cp;
  return (1 - u) * ((1 - v) * c[i][j] + v * c[i][j + 1]) + u * ((1 - v) * c[i + 1][j] + v * c[i + 1][j + 1]);
}
/** Rendimiento de NREL: constante, 94,4 %. Sirve de referencia para nuestro generador con pérdidas detalladas. */
const electric = (mechanical: number) => NREL.generatorEfficiency * mechanical;
const shaftPower = (omega: number) => N * generatorTorque(omega * N) * omega;
/** Punto de equilibrio resuelto con esa tabla y la misma ley de control. */
function reference(v: number) {
  const aero = (w: number, b: number) => (tableCp((w * R) / v, b) * 0.5 * 1.225 * A * v ** 3) / w, rated = CONTROL.ratedSpeed / N;
  const solve = (f: (x: number) => number, lo: number, hi: number) => { for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m; } return lo; };
  if (aero(rated, 0) * rated < CONTROL.ratedMechanicalPower) {
    const w = solve((x) => aero(x, 0) - N * generatorTorque(x * N), Math.max(0.72, (6 * v) / R), rated);
    return { omega: w, shaft: shaftPower(w), power: electric(N * generatorTorque(w * N) * w), pitch: 0 };
  }
  return { omega: rated, shaft: CONTROL.ratedMechanicalPower, power: 5e6, pitch: solve((b) => aero(rated, b) * rated - CONTROL.ratedMechanicalPower, 1, 28) };
}

describe('régimen permanente', () => {
  it('potencia y velocidad quedan a menos del 5 % de la referencia entre 5 y 25 m/s, y el paso a menos de 0,5°', () => {
    for (let v = 5; v <= 25; v++) {
      const a = powerPoint({ ...DEFAULTS, wind: v }), b = reference(v);
      expect(Math.abs(shaftPower(a.omega) / b.shaft - 1), `potencia en el eje a ${v} m/s`).toBeLessThan(0.05);
      // NREL usa un rendimiento constante; el nuestro baja a carga parcial, como en una máquina real.
      expect(a.electric / b.power, `potencia eléctrica a ${v} m/s`).toBeLessThan(1.05);
      expect(a.electric / b.power, `potencia eléctrica a ${v} m/s`).toBeGreaterThan(v < 8 ? 0.85 : 0.95);
      expect(Math.abs(a.omega / b.omega - 1), `velocidad a ${v} m/s`).toBeLessThan(0.05);
      expect(Math.abs(a.pitch / DEG - b.pitch), `paso a ${v} m/s`).toBeLessThan(0.5);
    }
  });
  it('la simulación en el tiempo llega al mismo equilibrio desde otras condiciones', () => {
    for (const [from, to] of [[7, 9], [18, 14]]) {
      const s = new Simulation({ wind: from }), p = powerPoint({ ...DEFAULTS, wind: to });
      s.set({ wind: to }); s.run(120);
      expect(Math.abs(s.omega / p.omega - 1)).toBeLessThan(0.002);
      expect(Math.abs(s.sample().electricPower / p.electric - 1)).toBeLessThan(0.005);
    }
  });
});

it('a potencia nominal el rendimiento total es el 94,4 % de NREL', () => {
  expect(powerPoint({ ...DEFAULTS, wind: 15 }).electric / CONTROL.ratedMechanicalPower).toBeCloseTo(0.944, 3);
});
