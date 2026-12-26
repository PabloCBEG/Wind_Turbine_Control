/**
 * Cinemática de la turbina: posiciones angulares impuestas, sin fuerzas.
 * Módulo puro (sin React ni Three.js). Ángulos en radianes, velocidades en rad/s.
 *
 * Convenio: el eje del rotor apunta a sotavento y los giros positivos siguen la regla de la mano derecha,
 * es decir, el rotor gira en sentido horario visto desde barlovento.
 */
import { GEARBOX, planetaryRatio, synchronousRpm } from '../model/turbine';

export interface PlanetaryAngles {
  carrier: number;
  sun: number;
  /** Giro absoluto de cada satélite sobre su propio eje. */
  planets: number[];
}
export interface DrivetrainAngles {
  stage1: PlanetaryAngles;
  stage2: PlanetaryAngles;
  wheel: number;
  pinion: number;
}

interface Planetary { sun: number; planet: number; ring: number; planets: number }

/** Dirección, respecto al eje principal, en la que engrana el piñón rápido. */
export const PINION_DIRECTION = Math.PI / 2;

/** Ángulo de un engranaje exterior B que engrana con A, si B está en la dirección `dir` desde A. */
export function meshExternal(angleA: number, teethA: number, teethB: number, dir: number): number {
  // Un diente de A coincide con un hueco de B en el punto primitivo.
  return dir + Math.PI + (Math.PI - (angleA - dir) * teethA) / teethB;
}

export function planetaryAngles(s: Planetary, carrier: number): PlanetaryAngles {
  const sun = carrier * planetaryRatio(s);
  const planets = Array.from({ length: s.planets }, (_, i) =>
    meshExternal(sun, s.sun, s.planet, carrier + (2 * Math.PI * i) / s.planets));
  return { carrier, sun, planets };
}

/** Propaga el ángulo del rotor por toda la multiplicadora. */
export function drivetrainAngles(rotorAngle: number): DrivetrainAngles {
  const stage1 = planetaryAngles(GEARBOX.stage1, rotorAngle);
  const stage2 = planetaryAngles(GEARBOX.stage2, stage1.sun);
  const wheel = stage2.sun;
  const pinion = meshExternal(wheel, GEARBOX.stage3.wheel, GEARBOX.stage3.pinion, PINION_DIRECTION);
  return { stage1, stage2, wheel, pinion };
}

/** Velocidades de cada eje (rpm, en valor absoluto) para una velocidad de rotor dada. */
export function shaftSpeeds(rotorRpm: number) {
  const intermediate1 = rotorRpm * planetaryRatio(GEARBOX.stage1);
  const intermediate2 = intermediate1 * planetaryRatio(GEARBOX.stage2);
  const generator = (intermediate2 * GEARBOX.stage3.wheel) / GEARBOX.stage3.pinion;
  return { rotor: rotorRpm, intermediate1, intermediate2, generator, slip: 1 - generator / synchronousRpm };
}
