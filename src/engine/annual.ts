/** Energía de un año: curva de potencia y reparto de Weibull de las velocidades del viento. Módulo puro. */
import type { CurvePoint } from './protocol';

export interface Site {
  /** Viento medio anual a la altura del buje, m/s. */
  mean: number;
  /** Factor de forma de Weibull: cuanto mayor, más regular es el viento. */
  shape: number;
  /** Fracción de energía perdida por estelas, averías y cables. */
  losses: number;
}
export const HOURS = 8766; // de un año medio
export const SITE: Site = { mean: 7.5, shape: 2, losses: 0.1 };

/** Función gamma de Lanczos, para x > 0,5. */
export function gamma(x: number) {
  const c = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  const y = x - 1, t = y + 7.5;
  return Math.sqrt(2 * Math.PI) * t ** (y + 0.5) * Math.exp(-t) * c.reduce((s, v, i) => s + v / (y + i + 1), 0.99999999999980993);
}
export const scale = (s: Site) => s.mean / gamma(1 + 1 / s.shape);
/** Fracción del tiempo con viento por debajo de `v`. */
export const below = (v: number, s: Site) => 1 - Math.exp(-((Math.max(0, v) / scale(s)) ** s.shape));

export interface Annual {
  /** Intervalos de 1 m/s: velocidad central, horas al año y energía bruta, J. */
  bins: { wind: number; hours: number; energy: number }[];
  /** Energía bruta y neta de un año, J, y factor de capacidad con la neta. */
  gross: number; net: number; capacity: number;
}
export function annual(curve: readonly CurvePoint[], s: Site, rated: number): Annual {
  const power = (v: number) => { // fuera de la curva la turbina está parada
    if (v < curve[0].wind || v > curve.at(-1)!.wind) return 0;
    const i = Math.max(1, curve.findIndex((p) => p.wind >= v)), a = curve[i - 1], b = curve[i];
    return a.electric + ((v - a.wind) / (b.wind - a.wind)) * (b.electric - a.electric);
  };
  const FINE = 20;
  const bins = Array.from({ length: 30 }, (_, k) => {
    let energy = 0;
    for (let j = 0; j < FINE; j++) { const lo = k + j / FINE, hi = lo + 1 / FINE; energy += power((lo + hi) / 2) * (below(hi, s) - below(lo, s)) * HOURS * 3600; }
    return { wind: k + 0.5, hours: (below(k + 1, s) - below(k, s)) * HOURS, energy };
  });
  const gross = bins.reduce((t, b) => t + b.energy, 0), net = gross * (1 - s.losses);
  return { bins, gross, net, capacity: net / (rated * HOURS * 3600) };
}
