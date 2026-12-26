/**
 * Aerodinámica del rotor por el método del elemento de pala y cantidad de movimiento (BEM), cuasiestacionaria.
 * Módulo puro. Unidades SI; ángulos en radianes salvo donde se indica.
 *
 * Cada sección se resuelve con la ecuación única de Ning (2014) en el ángulo de entrada φ, con pérdidas de
 * punta y de buje de Prandtl y la corrección de Buhl para inducciones altas. Incluye conicidad, inclinación
 * del eje, error de orientación y perfil vertical del viento. No incluye estela oblicua, entrada en pérdida
 * dinámica, sombra de torre ni retardo de la estela.
 */
import { DEG, NREL, hubHeight } from '../model/turbine';

export const BLADES = 3;
export const DISC_AREA = Math.PI * NREL.tipRadius ** 2;
export const BETZ = 16 / 27;

const STATIONS = NREL.blade.filter((s) => s.r > NREL.hubRadius && s.r < NREL.tipRadius);
/** Radio de cada sección a lo largo de la pala, en m. */
export const stationRadius = STATIONS.map((s) => s.r);

const CONE = NREL.precone * DEG, TILT = NREL.shaftTilt * DEG;
const cosCone = Math.cos(CONE), sinCone = Math.sin(CONE), cosTilt = Math.cos(TILT), sinTilt = Math.sin(TILT);

export interface Wind {
  /** Velocidad a la altura del buje, m/s. */
  speed: number;
  /** Exponente del perfil vertical: V(z) = V_buje · (z / H)^α. 0 = uniforme. */
  shear: number;
  /** Densidad del aire, kg/m³. */
  density: number;
}

export interface Section {
  /** Ángulo entre la velocidad relativa y el plano de giro. */
  inflow: number;
  /** Ángulo de ataque. */
  attack: number;
  /** Factor de inducción axial. */
  induction: number;
  cl: number; cd: number;
  /** Velocidad relativa del aire, m/s. */
  relative: number;
  /** Fuerza por metro de pala, normal al plano de giro (empuje) y en el sentido de giro, N/m. */
  normal: number; tangential: number;
}

/** Sustentación y resistencia del perfil, interpoladas linealmente en su polar. `alpha` en grados. */
export function polar(airfoil: number, alpha: number): [number, number] {
  const p = NREL.polars[airfoil], a = p.alpha;
  let lo = 0, hi = a.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m] <= alpha) lo = m; else hi = m; }
  const u = (alpha - a[lo]) / (a[hi] - a[lo]);
  return [p.cl[lo] + u * (p.cl[hi] - p.cl[lo]), p.cd[lo] + u * (p.cd[hi] - p.cd[lo])];
}

const prandtl = (x: number) => (2 / Math.PI) * Math.acos(Math.exp(-x));

/**
 * Resuelve una sección. `axial` y `rotational` son las componentes de la velocidad del aire que ve la sección
 * antes de contar la inducción: normal al plano de giro y en contra del movimiento de la pala.
 */
export function solveSection(index: number, axial: number, rotational: number, pitch: number, density: number): Section {
  const s = STATIONS[index], theta = s.twist * DEG + pitch;
  const solidity = (BLADES * s.chord) / (2 * Math.PI * s.r);
  let cl = 0, cd = 0, a = 0, ap = 0;
  const residual = (phi: number) => {
    const sin = Math.sin(phi), cos = Math.cos(phi);
    [cl, cd] = polar(s.airfoil, (phi - theta) / DEG);
    const tip = prandtl(((BLADES / 2) * (NREL.tipRadius - s.r)) / (s.r * sin));
    const root = prandtl(((BLADES / 2) * (s.r - NREL.hubRadius)) / (NREL.hubRadius * sin));
    const F = Math.max(1e-6, tip * root);
    const k = (solidity * (cl * cos + cd * sin)) / (4 * F * sin * sin);
    const kp = (solidity * (cl * sin - cd * cos)) / (4 * F * sin * cos);
    if (k <= 2 / 3) a = k / (1 + k);
    else { // Buhl: empuje empírico cuando la teoría de cantidad de movimiento deja de valer
      const g1 = 2 * F * k - (10 / 9 - F), g2 = Math.max(1e-12, 2 * F * k - F * (4 / 3 - F)), g3 = 2 * F * k - (25 / 9 - 2 * F);
      a = Math.abs(g3) < 1e-6 ? 1 - 1 / (2 * Math.sqrt(g2)) : (g1 - Math.sqrt(g2)) / g3;
    }
    ap = kp / (1 - kp);
    return sin / (1 - a) - (axial / rotational) * cos * (1 - kp);
  };
  let inflow = Math.atan2(axial, rotational);
  let solved = false;
  if (axial > 1e-6 && rotational > 1e-6) {
    let lo = 1e-6, hi = Math.PI / 2 - 1e-6, fl = residual(lo), fh = residual(hi);
    if (fl * fh < 0) {
      solved = true;
      let side = 0;
      for (let i = 0; i < 80 && hi - lo > 1e-6; i++) { // Illinois, con bisección cada pocos pasos como garantía
        const m = i % 4 === 3 ? (lo + hi) / 2 : (lo * fh - hi * fl) / (fh - fl), f = residual(m);
        inflow = m;
        if (Math.abs(f) < 1e-8) break;
        if (f * fh > 0) { hi = m; fh = f; if (side === 1) fl /= 2; side = 1; } else { lo = m; fl = f; if (side === -1) fh /= 2; side = -1; }
      }
      residual(inflow);
    }
  }
  if (!solved) { a = 0; ap = 0; [cl, cd] = polar(s.airfoil, Math.min(180, Math.max(-180, (inflow - theta) / DEG))); }
  const relative = Math.hypot(axial * (1 - a), rotational * (1 + ap)), q = 0.5 * density * relative * relative * s.chord;
  const sin = Math.sin(inflow), cos = Math.cos(inflow);
  return { inflow, attack: inflow - theta, induction: a, cl, cd, relative, normal: q * (cl * cos + cd * sin), tangential: q * (cl * sin - cd * cos) };
}

/** Viento que ve cada sección de una pala según su azimut (0 = arriba) y el error de orientación. */
export function inflowAt(r: number, azimuth: number, omega: number, yaw: number, wind: Wind): [number, number] {
  const ca = Math.cos(azimuth), sa = Math.sin(azimuth), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const z = NREL.towerHeight + NREL.towerToShaft + sinTilt * (NREL.overhang + r * sinCone) + cosTilt * r * cosCone * ca;
  const v = wind.speed * (wind.shear === 0 ? 1 : (z / hubHeight) ** wind.shear);
  // Viento horizontal expresado en los ejes del eje inclinado y orientado.
  const x = v * cosTilt * cy, y = v * sinTilt * cy, w = -v * sy;
  return [x * cosCone + (y * ca + w * sa) * sinCone, omega * r * cosCone - (-y * sa + w * ca)];
}

export interface BladeLoads {
  /** Par sobre el eje, N·m; empuje a lo largo del eje, N; momento flector en la raíz por el empuje, N·m. */
  torque: number; thrust: number; bending: number;
  /** Fuerza que recibe el primer modo de flexión, N: ∫ n·φ dr. */
  modal: number;
  sections?: Section[];
}

/** Primer modo de flexión de la pala: vale 0 en la raíz y 1 en la punta. */
export function flapShape(r: number) {
  const x = Math.min(1, Math.max(0, (r - NREL.hubRadius) / (NREL.tipRadius - NREL.hubRadius)));
  return NREL.flapShape.reduce((s, c, i) => s + c * x ** (i + 2), 0);
}
const SHAPES = STATIONS.map((s) => flapShape(s.r));

/** `flapRate`: velocidad de la punta a favor del viento por la vibración de la pala, m/s. La sección se aleja del aire a esa velocidad por φ. */
export function bladeLoads(wind: Wind, omega: number, pitch: number, yaw: number, azimuth: number, detail = false, flapRate = 0): BladeLoads {
  let torque = 0, thrust = 0, bending = 0, modal = 0, m0 = 0, r0: number = NREL.hubRadius, n0 = 0, t0 = 0;
  const sections: Section[] = [];
  const add = (r: number, n: number, t: number, shape: number) => { // trapecios; la carga es nula en la raíz y en la punta
    const d = r - r0;
    thrust += (d * (n + n0)) / 2;
    torque += (d * (t * r + t0 * r0)) / 2;
    bending += (d * (n * (r - NREL.hubRadius) + n0 * (r0 - NREL.hubRadius))) / 2;
    modal += (d * (n * shape + m0)) / 2;
    r0 = r; n0 = n; t0 = t; m0 = n * shape;
  };
  for (let i = 0; i < STATIONS.length; i++) {
    const [axial, rotational] = inflowAt(STATIONS[i].r, azimuth, omega, yaw, wind);
    const s = solveSection(i, axial - flapRate * SHAPES[i], rotational, pitch, wind.density);
    add(STATIONS[i].r, s.normal, s.tangential, SHAPES[i]);
    if (detail) sections.push(s);
  }
  add(NREL.tipRadius, 0, 0, 1);
  return { torque: torque * cosCone, thrust: thrust * cosCone, bending, modal, ...(detail && { sections }) };
}

export interface RotorLoads { torque: number; thrust: number; blades: BladeLoads[] }

export function rotorLoads(wind: Wind, omega: number, pitch: number | readonly number[], yaw: number, azimuth: number, detail = false, flapRates?: readonly number[]): RotorLoads {
  const blades = Array.from({ length: BLADES }, (_, i) => bladeLoads(wind, omega, typeof pitch === 'number' ? pitch : pitch[i], yaw, azimuth + (i * 2 * Math.PI) / BLADES, detail, flapRates?.[i]));
  return { torque: blades.reduce((s, b) => s + b.torque, 0), thrust: blades.reduce((s, b) => s + b.thrust, 0), blades };
}

/** Potencia del viento que atraviesa un disco como el del rotor: ½ρAv³, con la velocidad a la altura del buje. */
export const windPower = (w: Wind) => 0.5 * w.density * DISC_AREA * w.speed ** 3;

/** Coeficientes medios en una vuelta. Con rotor tripala bastan unos pocos azimuts dentro de un tercio de vuelta. */
export function coefficients(wind: Wind, omega: number, pitch: number, yaw = 0, samples = 4) {
  let q = 0, t = 0;
  for (let i = 0; i < samples; i++) { const l = rotorLoads(wind, omega, pitch, yaw, (i / samples) * ((2 * Math.PI) / BLADES)); q += l.torque / samples; t += l.thrust / samples; }
  return { torque: q, thrust: t, power: q * omega, cp: (q * omega) / windPower(wind), ct: t / (0.5 * wind.density * DISC_AREA * wind.speed ** 2) };
}
