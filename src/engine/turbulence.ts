/**
 * Turbulencia de la componente longitudinal con el espectro de Kaimal de IEC 61400-1.
 * Se usa la hipótesis de Taylor: el viento arrastra un patrón fijo de remolinos, así que la fluctuación depende de la distancia
 * recorrida y no del tiempo. El patrón es una suma de senos con fases fijas: mismo recorrido, mismo viento.
 * El rotor promedia los remolinos menores que él; se representa con un filtro de primer orden de longitud R (simplificación).
 */
import { NREL } from '../model/turbine';

/** Escala integral, m: L₁ = 8,1·Λ₁, con Λ₁ = 42 m para alturas de más de 60 m. */
export const LENGTH = 8.1 * 42;
/** Desviación típica del modelo normal de turbulencia para una intensidad de referencia, m/s. */
export const sigma = (reference: number, speed: number) => reference * (0.75 * speed + 5.6);

const COUNT = 80, LOW = 0.02, HIGH = 40; // número de onda reducido n = f·L/V
const waves = (() => {
  let seed = 20261226;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
  const ratio = (HIGH / LOW) ** (1 / COUNT);
  return Array.from({ length: COUNT }, (_, i) => {
    const lo = LOW * ratio ** i, n = lo * (1 + random() * (ratio - 1)), mid = lo * Math.sqrt(ratio);
    const variance = (4 / (1 + 6 * mid) ** (5 / 3)) * lo * (ratio - 1); // S(n)/σ² · Δn
    const filter = 1 / (1 + ((2 * Math.PI * n * NREL.tipRadius) / LENGTH) ** 2);
    return { k: (2 * Math.PI * n) / LENGTH, amplitude: Math.sqrt(2 * variance * filter), phase: 2 * Math.PI * random() };
  });
})();
/** Parte de la varianza que queda tras promediar en el rotor. */
export const averaged = waves.reduce((s, w) => s + w.amplitude ** 2 / 2, 0);
/** Fluctuación dividida por σ, en función de la distancia recorrida por el viento, m. */
export const fluctuation = (distance: number) => waves.reduce((s, w) => s + w.amplitude * Math.sin(w.k * distance + w.phase), 0);
