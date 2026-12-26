/** Fatiga: conteo de ciclos por el método de la lluvia y carga equivalente. Módulo puro. */

/** Exponente de la curva de fatiga: material compuesto de la pala y acero soldado de la torre. Valores habituales en el sector. */
export const WOHLER = { blade: 10, tower: 4 } as const;

/** Amplitudes completas (valle a pico) de los ciclos de una señal, con su cuenta: 1 si se cierra y 0,5 si no. ASTM E1049. */
export function rainflow(signal: readonly number[]): { range: number; count: number }[] {
  const turns: number[] = [];
  for (const v of signal) { // solo cuentan los puntos en los que la señal cambia de sentido
    const n = turns.length;
    if (n && v === turns[n - 1]) continue;
    if (n > 1 && (turns[n - 1] - turns[n - 2]) * (v - turns[n - 1]) > 0) turns[n - 1] = v; else turns.push(v);
  }
  const out: { range: number; count: number }[] = [], stack: number[] = [];
  for (const v of turns) {
    stack.push(v);
    while (stack.length >= 3) {
      const [a, b, c] = stack.slice(-3), last = Math.abs(c - b), previous = Math.abs(b - a);
      if (last < previous) break;
      if (stack.length === 3) { out.push({ range: previous, count: 0.5 }); stack.shift(); }
      else { out.push({ range: previous, count: 1 }); stack.splice(-3, 2); }
    }
  }
  for (let i = 1; i < stack.length; i++) out.push({ range: Math.abs(stack[i] - stack[i - 1]), count: 0.5 });
  return out;
}

/** Amplitud constante que, repetida una vez por segundo, dañaría lo mismo que la señal (regla de Miner). */
export function equivalentLoad(signal: readonly number[], seconds: number, m: number): number {
  return seconds > 0 ? (rainflow(signal).reduce((s, c) => s + c.count * c.range ** m, 0) / seconds) ** (1 / m) : 0;
}
/** Carga equivalente de varios casos según las horas que dura cada uno. */
export function combine(cases: { load: number; hours: number }[], m: number): number {
  const hours = cases.reduce((s, c) => s + c.hours, 0);
  return hours > 0 ? (cases.reduce((s, c) => s + c.hours * c.load ** m, 0) / hours) ** (1 / m) : 0;
}
/** Cuántas veces dura más una pieza si su carga equivalente pasa de `a` a `b`. */
export const lifeFactor = (a: number, b: number, m: number) => (a / b) ** m;
