import { describe, expect, it } from 'vitest';
import { drivetrainAngles, PINION_DIRECTION, shaftSpeeds } from '../src/engine/kinematics';
import { GEARBOX, gearboxRatio, NREL } from '../src/model/turbine';

const TAU = 2 * Math.PI;
/** Distancia de una fase (rad) al múltiplo de 2π más próximo. */
const offPhase = (x: number) => Math.abs(x - TAU * Math.round(x / TAU));

describe('multiplicadora', () => {
  it('da exactamente la relación de NREL', () => expect(gearboxRatio).toBeCloseTo(NREL.gearRatio, 12));
  it('el generador gira 97 veces por vuelta del rotor y en sentido contrario', () => {
    const a = drivetrainAngles(0.3), b = drivetrainAngles(0.3 + TAU);
    expect((b.pinion - a.pinion) / TAU).toBeCloseTo(-97, 9);
  });
  it('a velocidad nominal el generador va a 1173,7 rpm', () => expect(shaftSpeeds(12.1).generator).toBeCloseTo(1173.7, 6));
  it('los satélites se pueden montar equidistantes y no se tocan', () => {
    for (const s of [GEARBOX.stage1, GEARBOX.stage2]) {
      expect((s.sun + s.ring) % s.planets).toBe(0);
      expect(s.ring).toBe(s.sun + 2 * s.planet);
      const gap = (s.sun + s.planet) * Math.sin(Math.PI / s.planets) - (s.planet + 2);
      expect(gap).toBeGreaterThan(0);
    }
  });
  it.each([0, 0.137, 1.9, 40.2])('los dientes engranan sin interferir con el rotor a %f rad', (angle) => {
    const d = drivetrainAngles(angle);
    for (const [s, st] of [[d.stage1, GEARBOX.stage1], [d.stage2, GEARBOX.stage2]] as const) {
      s.planets.forEach((p, i) => {
        const dir = s.carrier + (TAU * i) / st.planets;
        // planeta–sol: diente frente a hueco; planeta–corona fija: diente frente a hueco
        expect(offPhase((s.sun - dir) * st.sun + (p - dir - Math.PI) * st.planet - Math.PI)).toBeLessThan(1e-6);
        expect(offPhase((0 - dir) * st.ring - (p - dir) * st.planet - Math.PI)).toBeLessThan(1e-6);
      });
    }
    const { wheel, pinion } = GEARBOX.stage3;
    expect(offPhase((d.wheel - PINION_DIRECTION) * wheel + (d.pinion - PINION_DIRECTION - Math.PI) * pinion - Math.PI)).toBeLessThan(1e-5);
  });
});
