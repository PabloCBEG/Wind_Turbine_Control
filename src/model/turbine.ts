/**
 * Ficha de la turbina. Única fuente de dimensiones y parámetros para el motor, la escena y las fichas.
 * Unidades SI. Las magnitudes de NREL se leen de nrel5mw.json (generado con `npm run datos`).
 */
import data from './nrel5mw.json' with { type: 'json' };

export const NREL = data;
export const DEG = Math.PI / 180;
export const RPM = Math.PI / 30;

/** De dónde sale un dato. La interfaz lo muestra siempre junto al valor. */
export type Source = 'nrel' | 'derivado' | 'supuesto' | 'representativo';

const TOWER_YOUNG = 210e9; // Pa, acero
const TOWER_DENSITY = 8500; // kg/m³, incluye pintura, pernos y bridas

/** Diámetro medio y espesor de la torre deducidos de masa y rigidez por metro (tubo de pared delgada). */
export const towerSections = data.tower.map((s) => {
  const area = s.massPerLength / TOWER_DENSITY;
  const diameter = Math.sqrt((8 * s.stiffness) / TOWER_YOUNG / area);
  const thickness = area / (Math.PI * diameter);
  return { height: s.h * data.towerHeight, outerRadius: (diameter + thickness) / 2, thickness };
});

export const hubHeight = data.towerHeight + data.towerToShaft + data.overhang * Math.sin(data.shaftTilt * DEG);

/** Multiplicadora: dos etapas planetarias con corona fija y una paralela. Dientes elegidos para dar 97:1 exacto. */
export const GEARBOX = {
  stage1: { sun: 24, planet: 36, ring: 96, planets: 3, module: 0.022, width: 0.62 },
  stage2: { sun: 24, planet: 36, ring: 96, planets: 3, module: 0.014, width: 0.38 },
  stage3: { wheel: 97, pinion: 25, module: 0.01, width: 0.3 },
} as const;

export const planetaryRatio = (s: { sun: number; ring: number }) => 1 + s.ring / s.sun;
export const gearboxRatio =
  planetaryRatio(GEARBOX.stage1) * planetaryRatio(GEARBOX.stage2) * (GEARBOX.stage3.wheel / GEARBOX.stage3.pinion);
/** Distancia entre el eje principal y el eje rápido. */
export const highSpeedOffset = ((GEARBOX.stage3.wheel + GEARBOX.stage3.pinion) / 2) * GEARBOX.stage3.module;

/** DFIG: elección de este proyecto; NREL no fija el tipo de generador. */
export const GENERATOR = { poles: 6, gridFrequency: 50, statorSlots: 72, rotorSlots: 54 } as const;
export const synchronousRpm = (60 * GENERATOR.gridFrequency) / (GENERATOR.poles / 2);

export const LIMITS = {
  rotorRpm: { min: 0, max: 14 },
  pitch: { min: 0, max: 90 },
  yaw: { min: -180, max: 180 },
} as const;
