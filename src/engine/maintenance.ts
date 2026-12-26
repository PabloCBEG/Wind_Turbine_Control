/** Sustitución de una pieza que se desgasta: cuándo conviene cambiarla. Teoría de la renovación. Módulo puro. */
import { gamma } from './annual';

export interface Upkeep {
  /** Vida media, años, y factor de forma de Weibull: 1 son averías al azar; por encima, desgaste. */
  life: number; wear: number;
  /** Edad a la que se cambia aunque funcione, años. */
  age: number;
  /** Fracción de averías que la vigilancia detecta a tiempo. */
  detection: number;
  /** Coste de cambiarla, €, y días de parada si se planifica o si rompe por sorpresa. */
  part: number; plannedDays: number; failureDays: number;
  /** Producción media, W, y precio de la energía, €/MWh. */
  power: number; price: number;
}
/**
 * Multiplicadora. Coste de una sustitución, 230.000 €: Carroll, McDonald y McMillan (2016), parques marinos. El resto son supuestos.
 */
export const UPKEEP: Upkeep = { life: 15, wear: 3, age: 12, detection: 0.7, part: 230e3, plannedDays: 5, failureDays: 40, power: 1.67e6, price: 60 };

export type Strategy = 'averia' | 'edad' | 'estado';
export interface Outcome { /** Coste medio, €/año. */ cost: number; /** Fracción del tiempo en marcha. */ availability: number; /** Averías por sorpresa cada diez años. */ failures: number }

const YEAR = 365.25;
const cost = (u: Upkeep, days: number) => u.part + ((u.power * days * 24) / 1e6) * u.price;
function cycle(years: number, failed: number, u: Upkeep): Outcome {
  const days = failed * u.failureDays + (1 - failed) * u.plannedDays, length = years + days / YEAR;
  return { cost: (failed * cost(u, u.failureDays) + (1 - failed) * cost(u, u.plannedDays)) / length, availability: years / length, failures: (10 * failed) / length };
}
export function evaluate(strategy: Strategy, u: Upkeep): Outcome {
  if (strategy === 'averia') return cycle(u.life, 1, u);
  if (strategy === 'estado') return cycle(u.life, 1 - u.detection, u); // la pieza se aprovecha casi hasta el final
  const eta = u.life / gamma(1 + 1 / u.wear), survives = (t: number) => Math.exp(-((t / eta) ** u.wear)), n = 200, h = u.age / n;
  let years = 0;
  for (let i = 0; i < n; i++) years += (h / 6) * (survives(i * h) + 4 * survives((i + 0.5) * h) + survives((i + 1) * h));
  return cycle(years, 1 - survives(u.age), u);
}
/** Edad de cambio más barata entre 1 y 30 años. */
export function bestAge(u: Upkeep): number {
  let best = 1;
  for (let a = 1; a <= 30; a += 0.5) if (evaluate('edad', { ...u, age: a }).cost < evaluate('edad', { ...u, age: best }).cost) best = a;
  return best;
}
