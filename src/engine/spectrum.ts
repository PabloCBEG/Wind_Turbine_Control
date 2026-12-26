/** Espectro de una señal muestreada a intervalos iguales: qué amplitud tiene cada ritmo. Módulo puro. */
export interface Spectrum { frequency: number[]; amplitude: number[] }

/** Transformada de Fourier con ventana de Hann, que evita que un ritmo se derrame sobre los vecinos. Amplitud en las unidades de la señal. */
export function spectrum(signal: readonly number[], step: number, max: number): Spectrum {
  const n = signal.length, frequency: number[] = [], amplitude: number[] = [];
  if (n < 32) return { frequency, amplitude };
  const mean = signal.reduce((a, b) => a + b, 0) / n, w = signal.map((v, i) => (v - mean) * (1 - Math.cos((2 * Math.PI * i) / n)));
  for (let k = 1; k / (n * step) <= max && k < n / 2; k++) {
    // Recurrencia de Goertzel: equivale a un término de la transformada, sin calcular un seno por muestra.
    const a = (2 * Math.PI * k) / n, c = 2 * Math.cos(a);
    let s1 = 0, s2 = 0;
    for (const v of w) { const s = v + c * s1 - s2; s2 = s1; s1 = s; }
    frequency.push(k / (n * step)); amplitude.push((2 / n) * Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - c * s1 * s2)));
  }
  return { frequency, amplitude };
}
/** Amplitud máxima cerca de una frecuencia, con dos tramos de margen a cada lado. */
export function near(s: Spectrum, f: number): number {
  const d = s.frequency[0] ?? 0;
  return Math.max(0, ...s.amplitude.filter((_, i) => Math.abs(s.frequency[i] - f) <= 2 * d));
}
