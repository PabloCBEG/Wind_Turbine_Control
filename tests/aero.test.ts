import { describe, expect, it } from 'vitest';
import { BETZ, coefficients, inflowAt, rotorLoads, solveSection, stationRadius } from '../src/engine/aero';
import { DEG, NREL } from '../src/model/turbine';
import rosco from './rosco-cp.json' with { type: 'json' };

const R = NREL.tipRadius, wind = (speed: number, shear = 0) => ({ speed, shear, density: 1.225 });
const cp = (tsr: number, pitch: number, shear = 0) => coefficients(wind(9, shear), (tsr * 9) / R, pitch * DEG).cp;

describe('aerodinámica del rotor', () => {
  it('reproduce la tabla de ROSCO, calculada con otro programa y perfil de viento 0,2', () => {
    let sum = 0, n = 0, worst = 0;
    rosco.tsr.forEach((l, i) => rosco.pitch.forEach((b, j) => {
      if (l < 3 || l > 11 || b < 0 || rosco.cp[i][j] < 0.05) return;
      const e = cp(l, b, 0.2) - rosco.cp[i][j]; sum += e * e; n++; worst = Math.max(worst, Math.abs(e));
    }));
    expect(n).toBeGreaterThan(200);
    expect(Math.sqrt(sum / n)).toBeLessThan(0.006);
    expect(worst).toBeLessThan(0.015);
  });
  it('el máximo Cp está en TSR 7,5 y paso 0, a menos del 1 % de la tabla', () => {
    expect(Math.abs(cp(7.5, 0, 0.2) / 0.465861 - 1)).toBeLessThan(0.01);
    expect(cp(7.5, 0)).toBeGreaterThan(cp(6, 0)); expect(cp(7.5, 0)).toBeGreaterThan(cp(9, 0)); expect(cp(7.5, 0)).toBeGreaterThan(cp(7.5, 3));
  });
  it('nunca supera el límite de Betz', () => {
    for (let l = 1; l <= 14; l += 0.5) for (let b = -4; b <= 30; b += 2) expect(cp(l, b)).toBeLessThan(BETZ);
  });
  it('cada sección cumple a la vez elemento de pala y cantidad de movimiento', () => {
    // Con inducción moderada, el empuje del anillo por ambas teorías debe coincidir.
    for (const i of [6, 9, 12]) {
      const r = stationRadius[i], w = 7.5 * 9 / R, s = solveSection(i, 9, w * r, 0, 1.225);
      const loss = (x: number) => (2 / Math.PI) * Math.acos(Math.exp(-x)), sin = Math.sin(s.inflow);
      const F = loss((1.5 * (R - r)) / (r * sin)) * loss((1.5 * (r - NREL.hubRadius)) / (NREL.hubRadius * sin));
      expect(s.induction).toBeLessThan(0.4);
      expect((3 * s.normal) / (4 * Math.PI * r * 1.225 * 81 * F * s.induction * (1 - s.induction))).toBeCloseTo(1, 3);
    }
  });
  it('potencia y par escalan con v³ y v² a igual TSR', () => {
    const a = coefficients(wind(6), (7 * 6) / R, 0), b = coefficients(wind(12), (7 * 12) / R, 0);
    expect(b.power / a.power).toBeCloseTo(8, 6); expect(b.torque / a.torque).toBeCloseTo(4, 6);
  });
  it('sin inclinación aparente ni perfil, desalinear a un lado u otro da casi lo mismo y siempre menos potencia', () => {
    const y = (d: number) => coefficients(wind(9), 1.05, 0, d * DEG, 12).cp;
    expect(y(20)).toBeLessThan(y(0)); expect(Math.abs(y(20) / y(-20) - 1)).toBeLessThan(0.02);
  });
  it('con perfil vertical la pala de arriba recibe más viento y más carga', () => {
    expect(inflowAt(50, 0, 1, 0, wind(9, 0.2))[0]).toBeGreaterThan(inflowAt(50, Math.PI, 1, 0, wind(9, 0.2))[0]);
    const l = rotorLoads(wind(9, 0.2), 1.05, 0, 0, 0);
    expect(l.blades[0].bending).toBeGreaterThan(l.blades[1].bending);
  });
});
