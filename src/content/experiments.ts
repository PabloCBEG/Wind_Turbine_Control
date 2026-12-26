/** Ensayos disponibles: qué se pregunta, qué se puede ajustar y qué dos escenarios se comparan. */
import type { Summary } from '../engine/experiment';
import { CHANGE_AT, type Scenario } from '../engine/protocol';
import { nf } from '../ui/format';

export interface Parameter { id: string; label: string; min: number; max: number; step: number; initial: number; unit: string; digits: number }
/** Resultados que se muestran en la tabla. */
export type Row = keyof Summary;
export interface Experiment { id: string; rows: Row[]; name: string; question: string; parameters: Parameter[]; scenarios: (p: Record<string, number>) => [Scenario, Scenario] }

export const EXPERIMENTS: Experiment[] = [
  {
    id: 'doble-viento', rows: ['wind', 'windPower', 'electricPower', 'cp', 'rpm', 'pitch', 'thrust'], name: 'Duplicar el viento',
    question: `¿Se multiplica por ocho la potencia generada cuando el viento se duplica? A mantiene el viento; en B empieza a subir a los ${CHANGE_AT} s, 1 m/s cada segundo, hasta el doble.`,
    parameters: [{ id: 'wind', label: 'Viento inicial', min: 4, max: 12, step: 0.5, initial: 5, unit: 'm/s', digits: 1 }],
    scenarios: ({ wind }) => [
      { name: `A: ${nf(wind, 1)} m/s`, start: { wind }, change: {} },
      { name: `B: de ${nf(wind, 1)} a ${nf(2 * wind, 1)} m/s`, start: { wind }, change: { wind: 2 * wind } },
    ],
  },
  {
    id: 'paso', rows: ['electricPower', 'cp', 'rpm', 'pitch', 'thrust', 'peakRpm', 'tripped'], name: 'Cambiar el paso de pala',
    question: `¿Cuánta potencia y cuánto empuje se pierden al girar las palas? A deja el control automático; en B el paso se fija a mano a los ${CHANGE_AT} s.`,
    parameters: [
      { id: 'wind', label: 'Viento', min: 5, max: 16, step: 0.5, initial: 9, unit: 'm/s', digits: 1 },
      { id: 'pitch', label: 'Paso en B', min: 0, max: 25, step: 1, initial: 6, unit: '°', digits: 0 },
    ],
    scenarios: ({ wind, pitch }) => [
      { name: 'A: automático', start: { wind }, change: {} },
      { name: `B: paso fijo de ${pitch}°`, start: { wind }, change: { autoPitch: false, pitch } },
    ],
  },
  {
    id: 'relacion', rows: ['electricPower', 'cp', 'rpm', 'generatorRpm', 'losses'], name: 'Cambiar la multiplicadora',
    question: 'Si la multiplicadora eleva más la velocidad, ¿gira más rápido el generador o más despacio el rotor? A usa la relación 97:1; B, la que elijas, con el mismo control.',
    parameters: [
      { id: 'wind', label: 'Viento', min: 5, max: 16, step: 0.5, initial: 9, unit: 'm/s', digits: 1 },
      { id: 'ratio', label: 'Relación en B', min: 80, max: 130, step: 1, initial: 115, unit: ': 1', digits: 0 },
    ],
    scenarios: ({ wind, ratio }) => [
      { name: 'A: 97:1', start: { wind }, change: {} }, { name: `B: ${ratio}:1`, start: { wind, gearRatio: ratio }, change: {} },
    ],
  },
  {
    id: 'resistencia', rows: ['electricPower', 'losses', 'statorCurrent', 'rotorCurrent'], name: 'Resistencia del generador',
    question: '¿Cuánta potencia se pierde si los devanados del generador tienen más resistencia, por ejemplo por usar menos cobre o trabajar más calientes?',
    parameters: [
      { id: 'wind', label: 'Viento', min: 5, max: 16, step: 0.5, initial: 12, unit: 'm/s', digits: 1 },
      { id: 'factor', label: 'Resistencia en B', min: 1, max: 5, step: 0.5, initial: 3, unit: 'veces', digits: 1 },
    ],
    scenarios: ({ wind, factor }) => [
      { name: 'A: original', start: { wind }, change: {} }, { name: `B: ${nf(factor, 1)} veces`, start: { wind, resistance: factor }, change: {} },
    ],
  },
  {
    id: 'reactiva', rows: ['electricPower', 'reactive', 'statorCurrent', 'rotorCurrent', 'losses'], name: 'Entregar potencia reactiva',
    question: '¿Qué cuesta entregar o absorber potencia reactiva? Compara la potencia generada, las corrientes y las pérdidas.',
    parameters: [
      { id: 'wind', label: 'Viento', min: 5, max: 16, step: 0.5, initial: 9, unit: 'm/s', digits: 1 },
      { id: 'reactive', label: 'Reactiva en B', min: -2, max: 2, step: 0.1, initial: 2, unit: 'Mvar', digits: 1 },
    ],
    scenarios: ({ wind, reactive }) => [
      { name: 'A: sin reactiva', start: { wind }, change: {} }, { name: `B: ${nf(reactive, 1)} Mvar`, start: { wind, reactive }, change: {} },
    ],
  },
  {
    id: 'inercia', rows: ['electricPower', 'rpm', 'peakRpm', 'overshoot', 'settling', 'peakShaft', 'tripped'], name: 'Inercia del rotor',
    question: `¿Conviene un rotor más pesado? En los dos casos el viento sube a los ${CHANGE_AT} s, 1 m/s cada segundo. Compara cuánto tarda cada uno y qué velocidad máxima alcanza.`,
    parameters: [
      { id: 'from', label: 'Viento inicial', min: 5, max: 12, step: 0.5, initial: 7, unit: 'm/s', digits: 1 },
      { id: 'to', label: 'Viento final', min: 8, max: 20, step: 0.5, initial: 14, unit: 'm/s', digits: 1 },
      { id: 'factor', label: 'Inercia en B', min: 0.5, max: 3, step: 0.5, initial: 2, unit: 'veces', digits: 1 },
    ],
    scenarios: ({ from, to, factor }) => [
      { name: 'A: original', start: { wind: from }, change: { wind: to } },
      { name: `B: ${nf(factor, 1)} veces`, start: { wind: from, rotorInertia: factor }, change: { wind: to } },
    ],
  },
  {
    id: 'ajuste', name: 'Ajustar el controlador', rows: ['rpm', 'overshoot', 'settling', 'peakShaft', 'electricPower', 'tripped'],
    question: `¿Qué pasa si el controlador de paso está mal ajustado? El viento sube 2 m/s a los ${CHANGE_AT} s. A usa los valores de NREL; B, los que elijas.`,
    parameters: [
      { id: 'wind', label: 'Viento inicial', min: 13, max: 20, step: 0.5, initial: 14, unit: 'm/s', digits: 1 },
      { id: 'kp', label: 'Kp en B', min: 0, max: 5, step: 0.1, initial: 1, unit: '× NREL', digits: 1 },
      { id: 'ki', label: 'Ki en B', min: 0, max: 10, step: 0.5, initial: 8, unit: '× NREL', digits: 1 },
      { id: 'kd', label: 'Kd en B', min: 0, max: 0.05, step: 0.005, initial: 0, unit: 's²', digits: 3 },
    ],
    scenarios: ({ wind, kp, ki, kd }) => [
      { name: 'A: NREL', start: { wind }, change: { wind: wind + 2 } }, { name: `B: Kp × ${nf(kp, 1)}, Ki × ${nf(ki, 1)}`, start: { wind, kp, ki, kd }, change: { wind: wind + 2 } },
    ],
  },
  {
    id: 'orientacion', name: 'Cambio de dirección del viento', rows: ['electricPower', 'cp', 'rpm', 'thrust', 'tripped'],
    question: `¿Cuánto se pierde si la góndola no sigue al viento? La dirección cambia a los ${CHANGE_AT} s. A se orienta sola; B se queda quieta.`,
    parameters: [
      { id: 'wind', label: 'Viento', min: 5, max: 16, step: 0.5, initial: 8, unit: 'm/s', digits: 1 },
      { id: 'direction', label: 'Cambio de dirección', min: 5, max: 40, step: 1, initial: 20, unit: '°', digits: 0 },
    ],
    scenarios: ({ wind, direction }) => [
      { name: 'A: automática', start: { wind }, change: { direction }, duration: 180 }, { name: 'B: fija', start: { wind, autoYaw: false }, change: { direction }, duration: 180 },
    ],
  },
  {
    id: 'corte', name: 'Viento por encima del límite', rows: ['wind', 'electricPower', 'rpm', 'pitch', 'thrust', 'peakRpm', 'tripped'],
    question: `¿Qué ocurre si el viento pasa de 25 m/s? En los dos casos sube desde 20 m/s a los ${CHANGE_AT} s. A llega a 24 m/s; B, al valor que elijas.`,
    parameters: [{ id: 'wind', label: 'Viento final en B', min: 22, max: 30, step: 0.5, initial: 28, unit: 'm/s', digits: 1 }],
    scenarios: ({ wind }) => [{ name: 'A: 24 m/s', start: { wind: 20 }, change: { wind: 24 } }, { name: `B: ${nf(wind, 1)} m/s`, start: { wind: 20 }, change: { wind } }],
  },
  {
    id: 'parada', name: 'Parada normal o de emergencia', rows: ['peakRpm', 'peakShaft', 'rpm', 'pitch'],
    question: `¿Por qué no se usa siempre la parada de emergencia? Las dos órdenes se dan a los ${CHANGE_AT} s. Compara el tiempo de frenado y el par máximo en el eje.`,
    parameters: [{ id: 'wind', label: 'Viento', min: 5, max: 24, step: 0.5, initial: 12, unit: 'm/s', digits: 1 }],
    scenarios: ({ wind }) => [{ name: 'A: normal', start: { wind }, change: { order: 'paro' } }, { name: 'B: emergencia', start: { wind }, change: { order: 'emergencia' } }],
  },
  {
    id: 'turbulencia', name: 'Viento turbulento', rows: ['electricPower', 'powerSpread', 'bendingRange', 'bladeFatigue', 'towerFatigue', 'vibration', 'peakShaft', 'peakRpm', 'tripped'],
    question: `¿Cuánto castiga la turbulencia a la máquina? El viento medio es el mismo. En B empieza la turbulencia a los ${CHANGE_AT} s.`,
    parameters: [
      { id: 'wind', label: 'Viento medio', min: 6, max: 22, step: 0.5, initial: 12, unit: 'm/s', digits: 1 },
      { id: 'level', label: 'Turbulencia en B', min: 2, max: 20, step: 1, initial: 16, unit: '%', digits: 0 },
    ],
    scenarios: ({ wind, level }) => [{ name: 'A: viento constante', start: { wind }, change: {} }, { name: `B: ${level} %`, start: { wind }, change: { turbulence: level / 100 } }],
  },
  {
    id: 'veleta', name: 'Veleta averiada', rows: ['electricPower', 'cp', 'rpm', 'thrust', 'tripped'],
    question: `¿Se nota una veleta que mide mal? A está sana; en B la veleta indica 25° de más desde los ${CHANGE_AT} s.`,
    parameters: [{ id: 'wind', label: 'Viento', min: 5, max: 16, step: 0.5, initial: 8, unit: 'm/s', digits: 1 }],
    scenarios: ({ wind }) => [{ name: 'A: sana', start: { wind }, change: {}, duration: 180 }, { name: 'B: averiada', start: { wind }, change: { fault: 'veleta' }, duration: 180 }],
  },
  {
    id: 'perdida-red', name: 'Pérdida de la red', rows: ['peakRpm', 'peakShaft', 'vibration', 'pitch', 'tripped'],
    question: `Si la red desaparece, el generador deja de frenar el rotor. ¿Cuánto se acelera? A recibe una orden de parada normal; B pierde la red a los ${CHANGE_AT} s.`,
    parameters: [{ id: 'wind', label: 'Viento', min: 5, max: 24, step: 0.5, initial: 14, unit: 'm/s', digits: 1 }],
    scenarios: ({ wind }) => [{ name: 'A: parada normal', start: { wind }, change: { order: 'paro' } }, { name: 'B: sin red', start: { wind }, change: { fault: 'red' } }],
  },
  {
    id: 'recorte', name: 'Recorte del empuje', rows: ['electricPower', 'thrust', 'tipMax', 'bladeFatigue', 'towerFatigue', 'tripped'],
    question: 'Girar las palas un poco antes de lo necesario alivia la máquina. ¿A cambio de cuánta potencia? El viento es el mismo en los dos casos.',
    parameters: [
      { id: 'wind', label: 'Viento medio', min: 8, max: 18, step: 0.5, initial: 11.5, unit: 'm/s', digits: 1 },
      { id: 'level', label: 'Turbulencia', min: 0, max: 20, step: 1, initial: 14, unit: '%', digits: 0 },
      { id: 'trim', label: 'Recorte en B', min: 0, max: 25, step: 1, initial: 15, unit: '%', digits: 0 },
    ],
    scenarios: ({ wind, level, trim }) => [{ name: 'A: sin recorte', start: { wind, turbulence: level / 100 }, change: {} }, { name: `B: recorte del ${trim} %`, start: { wind, turbulence: level / 100, shaving: trim / 100 }, change: {} }],
  },
];
