export const nf = (v: number, d = 0) => v.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always', signDisplay: 'negative' });
/** Potencia en MW, o en kW si es menor de 1 MW. */
export const power = (w: number) => (Math.abs(w) < 1e6 ? `${nf(w / 1e3)} kW` : `${nf(w / 1e6, 2)} MW`);
