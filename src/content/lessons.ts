/** Orden de estudio: de la máquina completa a cada fenómeno y, al final, a la operación y la energía. */
import { control, generator, grid, operation, wind, type Lesson } from './lessons-core';
import { blades, dynamics, energy, intro, structure } from './lessons-more';

export type { Context, Lesson, Step } from './lessons-core';
export const LESSONS: Lesson[] = [intro, wind, blades, dynamics, generator, grid, control, structure, operation, energy];
