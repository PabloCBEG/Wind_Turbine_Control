/**
 * Primer modo de flexión de la torre en la dirección del viento, como una masa y un muelle en la góndola.
 * Rigidez y masa equivalente salen de la distribución de NREL con la deformada estática de una carga en la punta (Rayleigh).
 */
import { NREL, TOWER_MODE } from '../model/turbine';

const N = 400, H = NREL.towerHeight, dz = H / N;
const at = (h: number, key: 'massPerLength' | 'stiffness') => {
  const x = h * (NREL.tower.length - 1), i = Math.min(NREL.tower.length - 2, Math.floor(x));
  return NREL.tower[i][key] + (x - i) * (NREL.tower[i + 1][key] - NREL.tower[i][key]);
};
const shape: number[] = [0];
let slope = 0;
for (let i = 0; i < N; i++) { // flecha por newton: EI·w'' = H − z
  const z = (i + 0.5) * dz, d = ((H - z) / at(z / H, 'stiffness')) * dz;
  shape.push(shape[i] + (slope + d / 2) * dz); slope += d;
}
const tip = shape[N], topMass = NREL.nacelleMass + NREL.hubMass + 3 * TOWER_MODE.bladeMass;
export const TOWER_STIFFNESS = 1 / tip;
export const TOWER_MASS = topMass + shape.slice(1).reduce((s, w, i) => s + at((i + 0.5) / N, 'massPerLength') * ((w + shape[i]) / 2 / tip) ** 2 * dz, 0);
export const TOWER_FREQUENCY = Math.sqrt(TOWER_STIFFNESS / TOWER_MASS) / (2 * Math.PI);
export const TOWER_DAMPING = 2 * TOWER_MODE.damping * Math.sqrt(TOWER_STIFFNESS * TOWER_MASS);
