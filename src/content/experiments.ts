/** Ensayos disponibles: qué se pregunta, qué se puede ajustar y qué dos escenarios se comparan. */
import { CHANGE_AT, type Scenario } from '../engine/protocol';
import { nf } from '../ui/format';

export interface Parameter { id: string; label: string; min: number; max: number; step: number; initial: number; unit: string; digits: number }
export interface Experiment { id: string; name: string; question: string; parameters: Parameter[]; scenarios: (p: Record<string, number>) => [Scenario, Scenario] }

export const EXPERIMENTS: Experiment[] = [
  {
    id: 'doble-viento', name: 'Duplicar el viento',
    question: `¿Se multiplica por ocho la potencia entregada cuando el viento se duplica? A mantiene el viento; en B empieza a subir a los ${CHANGE_AT} s, 1 m/s cada segundo, hasta el doble.`,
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
];
