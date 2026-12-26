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

export const TOWER_YOUNG = 210e9; // Pa, acero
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

/**
 * Pérdidas de la multiplicadora: 2 % del par transmitido más un rozamiento del 0,5 % de la potencia nominal.
 * Coeficientes de A. Petersson, «Analysis, Modeling and Control of Doubly-Fed Induction Generators for Wind Turbines»
 * (Chalmers, 2005), que los da como razonables para una multiplicadora de 2 MW.
 */
export const GEARBOX_LOSS = { mesh: 0.02, friction: 0.005 } as const;

/**
 * DFIG: elección de este proyecto; NREL no fija el tipo de generador ni sus parámetros. Impedancias por unidad (base 5 MVA y
 * tensión de estátor), típicas de la misma tesis. Las resistencias se ajustan cerca de su valor típico de 0,01 para que el
 * rendimiento total a potencia nominal sea el 94,4 % de NREL.
 */
export const GENERATOR = {
  poles: 6, gridFrequency: 50, statorSlots: 72, rotorSlots: 54,
  ratedApparent: 5e6, statorVoltage: 950, // V entre fases
  statorResistance: 0.01158, rotorResistance: 0.01158, statorLeakage: 0.15, rotorLeakage: 0.15, magnetizing: 4, ironResistance: 200,
  /** Espiras del estátor entre espiras del rotor. */
  turnsRatio: 0.4,
  /** Ventilación y rozamiento propios, fracción de la potencia nominal a velocidad síncrona. */
  windage: 0.004,
  /** Caída equivalente de los semiconductores, V, y resistencia de una válvula de 1 A, Ω. */
  valveDrop: 3.88, valveResistance: 1.76,
  /** Corrientes máximas en régimen permanente, por unidad de la base del estátor. */
  maxStatorCurrent: 1, maxRotorCurrent: 1.1,
} as const;

/** Convertidor, bus de continua y transformador: supuestos de este proyecto, dimensionados para el DFIG anterior. */
export const POWER_ELECTRONICS = {
  dcVoltage: 1500, // V
  dcCapacitance: 0.03, // F
  maxGridCurrent: 0.3, // por unidad
  rotorLoop: 600, dcLoop: 100, gridLag: 0.002, // rad/s, rad/s, s
  magnetizingTime: 1, // s, rampa previa a cerrar el interruptor
  syncTolerance: 0.02, // diferencia de tensión admitida al conectar, por unidad
} as const;
export const TRANSFORMER = { highVoltage: 33e3, reactance: 0.06, resistance: 0.006, noLoad: 0.001 } as const;
export const synchronousRpm = (60 * GENERATOR.gridFrequency) / (GENERATOR.poles / 2);

/**
 * Control básico de NREL (Jonkman et al., 2009), en el eje rápido. Velocidades en rad/s, par en N·m.
 * El integrador y los límites están en src/engine/control.ts.
 */
export const CONTROL = {
  ratedPower: 5e6, // W eléctricos
  ratedMechanicalPower: 5e6 / data.generatorEfficiency,
  ratedSpeed: data.ratedRotorSpeed * RPM * data.gearRatio,
  cutInSpeed: 70.16224, region2Speed: 91.21091, region3Speed: 121.6805, region25Slip: 0.1,
  optimalGain: 2.332287, // N·m/(rad/s)²
  maxTorque: 47402.91, maxTorqueRate: 15000,
  pitchKp: 0.01882681, pitchKi: 0.008068634, pitchGainAngle: 0.1099965,
  maxPitch: 90 * DEG, maxPitchRate: 8 * DEG,
  filterCorner: 1.570796,
} as const;

/** Viento de arranque, nominal y de parada, m/s. `rate`: variación máxima al cambiar el viento a mano, m/s² (supuesto). */
export const WIND = { cutIn: 3, rated: 11.4, cutOut: 25, rate: 1 } as const;
/** Protección: supuestos de este proyecto, NREL no los publica. `misalignment`: error medio de orientación, °. */
export const PROTECTION = { overspeed: 1.2, windAverage: 10, misalignment: 45 } as const;

/**
 * Orientación. La velocidad, 0,3°/s, es la de NREL; el resto son supuestos: el error se promedia, los motores arrancan al
 * pasar de `start` y paran al bajar de `stop`. `windRate`: giro máximo del viento al cambiarlo a mano, °/s.
 */
export const YAW = { rate: 0.3, average: 10, start: 8, stop: 0.5, windRate: 1 } as const;
/** Freno del eje rápido: par y tiempo de aplicación del modelo de NREL para OpenFAST. */
export const BRAKE = { torque: 28116.2, time: 0.6 } as const;
/** Velocidad de paso en una parada normal, rad/s (supuesto): más suave que la de emergencia. */
export const STOP_PITCH_RATE = 2 * DEG;

/** Masa de una pala, kg, y amortiguamiento estructural de la torre, fracción del crítico: valores de NREL. */
export const TOWER_MODE = { bladeMass: 17740, damping: 0.01 } as const;

/**
 * Temperaturas: un nodo por equipo, C·dT/dt = pérdidas − h·(T − ambiente). Supuestos de este proyecto, elegidos para dar unos 60 °C
 * en el aceite y 95 °C en los devanados a plena carga. `capacity`, J/K: solo lo que responde en minutos (aceite y superficies de
 * los dientes; cobre). `failed`: parte de la refrigeración que queda cuando fallan bombas o ventiladores.
 */
export const THERMAL = {
  ambient: 20,
  oil: { capacity: 2e6, conductance: 3300, warning: 75, trip: 85 },
  winding: { capacity: 1e6, conductance: 2000, warning: 120, trip: 140 },
  failed: 0.15,
} as const;
/** Avisos y protecciones de vigilancia: supuestos. Aceleración eficaz de la góndola en m/s²; velocidad, fracción de la nominal. */
export const MONITOR = { vibration: { warning: 0.7, trip: 1.2, average: 10 }, speed: 1.1, yaw: 15, pitchError: 2, production: 0.88, productionAverage: 60 } as const;
/** Desvío de la veleta averiada, °. */
export const VANE_OFFSET = 25;

export const LIMITS = {
  turbulence: { min: 0, max: 0.2 }, shaving: { min: 0, max: 0.25 },
  wind: { min: 0, max: 30 },
  shear: { min: 0, max: 0.4 },
  pitch: { min: 0, max: 90 },
  yaw: { min: -60, max: 60 },
  direction: { min: -60, max: 60 },
  kp: { min: 0, max: 5 }, ki: { min: 0, max: 10 }, kd: { min: 0, max: 0.05 }, torqueGain: { min: 0.5, max: 2 },
  reactive: { min: -2, max: 2 }, // Mvar
} as const;
