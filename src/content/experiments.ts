/** Ensayos disponibles: qué se pregunta, qué se puede ajustar y qué dos escenarios se comparan. */
import { CHANGE_AT, type Scenario } from '../engine/protocol';
import { nf } from '../ui/format';

export interface Parameter { id: string; label: string; min: number; max: number; step: number; initial: number; unit: string; digits: number }
export interface Experiment { id: string; name: string; question: string; parameters: Parameter[]; scenarios: (p: Record<string, number>) => [Scenario, Scenario] }

export const EXPERIMENTS: Experiment[] = [
  {
    id: 'doble-viento', name: 'Duplicar el viento',
    question: `¿Se multiplica por ocho la potencia generada cuando el viento se duplica? A mantiene el viento; en B empieza a subir a los ${CHANGE_AT} s, 1 m/s cada segundo, hasta el doble.`,
    parameters: [{ id: 'wind', label: 'Viento inicial', min: 4, max: 12, step: 0.5, initial: 5, unit: 'm/s', digits: 1 }],
    scenarios: ({ wind }) => [
      { name: `A: ${nf(wind, 1)} m/s`, start: { wind }, change: {} },
      { name: `B: de ${nf(wind, 1)} a ${nf(2 * wind, 1)} m/s`, start: { wind }, change: { wind: 2 * wind } },
    ],
  },
  {
    id: 'paso', name: 'Cambiar el paso de pala',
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
    id: 'relacion', name: 'Cambiar la multiplicadora',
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
    id: 'resistencia', name: 'Resistencia del generador',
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
    id: 'reactiva', name: 'Entregar potencia reactiva',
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
    id: 'inercia', name: 'Inercia del rotor',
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
];
