/** Ejercicios numéricos con datos al azar. La solución se calcula con las mismas ecuaciones y parámetros que el simulador. */
import { DISC_AREA } from '../engine/aero';
import { HOURS } from '../engine/annual';
import { sigma } from '../engine/turbulence';
import { CONTROL, DEG, NREL, RPM, synchronousRpm, YAW } from '../model/turbine';
import { nf } from '../ui/format';

type Data = Record<string, number>;
export interface Exercise {
  id: string; lesson: string; unit: string; digits: number;
  /** Margen admitido, fracción de la solución; 0,02 por defecto. */
  margin?: number;
  /** Valores posibles de cada dato. */
  data: Record<string, number[]>;
  text: (d: Data) => string; answer: (d: Data) => number;
  hint: string; solution: (d: Data) => string;
}

const J = NREL.drivetrainInertia, A = DISC_AREA, SQRT3 = Math.sqrt(3);
export const EXERCISES: Exercise[] = [
  {
    id: 'area', lesson: 'turbina', unit: 'm²', digits: 0, data: { d: [80, 90, 100, 112, 126, 150] },
    text: ({ d }) => `Un rotor tiene ${d} m de diámetro. ¿Qué área barre?`, answer: ({ d }) => (Math.PI * d * d) / 4,
    hint: 'Es el área de un círculo. Ojo: el dato es el diámetro, no el radio.', solution: ({ d }) => `A = π · (${d}/2)²`,
  },
  {
    id: 'energia-horas', lesson: 'turbina', unit: 'MWh', digits: 1, data: { p: [1.2, 2.4, 3.5, 5], h: [6, 10, 15, 24] },
    text: ({ p, h }) => `La turbina entrega ${nf(p, 1)} MW constantes durante ${h} horas. ¿Cuánta energía produce?`, answer: ({ p, h }) => p * h,
    hint: 'Energía es potencia por tiempo. Con megavatios y horas sale directamente en MWh.', solution: ({ p, h }) => `E = ${nf(p, 1)} · ${h}`,
  },
  {
    id: 'potencia-viento', lesson: 'viento', unit: 'MW', digits: 2, data: { v: [6, 7, 8, 9, 10, 12] },
    text: ({ v }) => `¿Qué potencia trae un viento de ${v} m/s que cruza un rotor de ${nf(A)} m²? Densidad del aire: 1,225 kg/m³.`, answer: ({ v }) => (0.5 * 1.225 * A * v ** 3) / 1e6,
    hint: 'P = ½ρAv³ sale en vatios. Divide entre un millón.', solution: ({ v }) => `P = ½ · 1,225 · ${nf(A)} · ${v}³ / 10⁶`,
  },
  {
    id: 'tsr', lesson: 'viento', unit: '', digits: 2, data: { n: [8, 9, 10, 11, 12], v: [6, 7, 8, 10] },
    text: ({ n, v }) => `El rotor gira a ${n} rpm con ${v} m/s de viento. Su radio es de ${NREL.tipRadius} m. ¿Cuál es la velocidad específica, λ?`, answer: ({ n, v }) => (n * RPM * NREL.tipRadius) / v,
    hint: 'Pasa primero las rpm a radianes por segundo: multiplica por 2π/60.', solution: ({ n, v }) => `λ = (${n} · 2π/60) · ${NREL.tipRadius} / ${v}`,
  },
  {
    id: 'ataque', lesson: 'palas', unit: '°', digits: 1, data: { f: [9, 10.5, 12, 13.5], t: [2, 3.5, 4], b: [0, 1, 2.5] },
    text: ({ f, t, b }) => `El aire llega con ${nf(f, 1)}° respecto al plano de giro. La torsión de la sección es de ${nf(t, 1)}° y el paso, de ${nf(b, 1)}°. ¿Cuál es el ángulo de ataque?`, answer: ({ f, t, b }) => f - t - b,
    hint: 'La torsión y el paso giran la pala hacia el aire, así que los dos restan.', solution: ({ f, t, b }) => `α = ${nf(f, 1)} − (${nf(t, 1)} + ${nf(b, 1)})`,
  },
  {
    id: 'sustentacion', lesson: 'palas', unit: 'N/m', digits: 0, data: { w: [40, 50, 60], c: [2, 2.5, 3], l: [0.8, 0.9, 1, 1.1] },
    text: ({ w, c, l }) => `¿Cuánta sustentación da cada metro de una sección con cuerda de ${nf(c, 1)} m y un coeficiente de sustentación de ${nf(l, 1)}, si el aire llega a ${w} m/s? Densidad: 1,225 kg/m³.`, answer: ({ w, c, l }) => 0.5 * 1.225 * w * w * c * l,
    hint: 'L = ½ρW² por la cuerda y por el coeficiente. La velocidad que cuenta es la relativa, y va al cuadrado.', solution: ({ w, c, l }) => `L = ½ · 1,225 · ${w}² · ${nf(c, 1)} · ${nf(l, 1)}`,
  },
  {
    id: 'aceleracion', lesson: 'dinamica', unit: 'rpm/s', digits: 3, data: { a: [2.6, 2.9, 3.2, 3.6], r: [1.6, 1.9, 2.2] },
    text: ({ a, r }) => `El viento aplica ${nf(a, 1)} MN·m y el generador opone ${nf(r, 1)} MN·m, vistos desde el eje lento. La inercia total es de ${nf(J / 1e6, 1)}·10⁶ kg·m². ¿Cuántas rpm gana el rotor cada segundo?`, answer: ({ a, r }) => ((a - r) * 1e6) / J / RPM,
    hint: 'La diferencia de pares entre la inercia da rad/s². Para pasar a rpm por segundo multiplica por 60/2π.', solution: ({ a, r }) => `(${nf(a, 1)} − ${nf(r, 1)}) / ${nf(J / 1e6, 1)} · 60/2π`,
  },
  {
    id: 'energia-giro', lesson: 'dinamica', unit: 'MJ', digits: 1, data: { n: [7, 8, 9, 10, 11, 12] },
    text: ({ n }) => `¿Cuánta energía de giro guarda el conjunto a ${n} rpm? Inercia total: ${nf(J / 1e6, 1)}·10⁶ kg·m².`, answer: ({ n }) => (0.5 * J * (n * RPM) ** 2) / 1e6,
    hint: 'E = ½Jω², con ω en radianes por segundo.', solution: ({ n }) => `E = ½ · ${nf(J / 1e6, 1)} · (${n} · 2π/60)²`,
  },
  {
    id: 'deslizamiento', lesson: 'generador', unit: '%', digits: 1, data: { n: [7.5, 8.5, 9.5, 11, 12] },
    text: ({ n }) => `El rotor gira a ${nf(n, 1)} rpm, la multiplicadora eleva ${NREL.gearRatio} veces y el campo gira a ${nf(synchronousRpm)} rpm. ¿Cuál es el deslizamiento? Ponle signo.`, answer: ({ n }) => 100 * (1 - (n * NREL.gearRatio) / synchronousRpm),
    hint: 'Es negativo cuando el generador gira más rápido que el campo.', solution: ({ n }) => `s = (${nf(synchronousRpm)} − ${nf(n, 1)} · ${NREL.gearRatio}) / ${nf(synchronousRpm)} · 100`,
  },
  {
    id: 'par', lesson: 'generador', unit: 'MN·m', digits: 2, data: { p: [1.5, 2.2, 3.4, 5.3], n: [9, 10, 11, 12] },
    text: ({ p, n }) => `El eje lento transmite ${nf(p, 1)} MW a ${n} rpm. ¿Qué par soporta?`, answer: ({ p, n }) => p / (n * RPM),
    hint: 'Potencia es par por velocidad, con la velocidad en radianes por segundo.', solution: ({ p, n }) => `Q = ${nf(p, 1)} / (${n} · 2π/60)`,
  },
  {
    id: 'corriente', lesson: 'red', unit: 'A', digits: 0, data: { s: [1.5, 2.5, 3.6, 4.2], v: [690, 950] },
    text: ({ s, v }) => `Un generador trifásico entrega ${nf(s, 1)} MVA a ${v} V entre fases. ¿Qué corriente eficaz lleva cada fase?`, answer: ({ s, v }) => (s * 1e6) / (SQRT3 * v),
    hint: 'Despeja I de S = √3·V·I y usa voltiamperios, no megavoltiamperios.', solution: ({ s, v }) => `I = ${nf(s, 1)}·10⁶ / (√3 · ${v})`,
  },
  {
    id: 'factor-potencia', lesson: 'red', unit: '', digits: 2, data: { p: [2, 3, 4], q: [0.8, 1.2, 1.6, 2] },
    text: ({ p, q }) => `La turbina entrega ${p} MW y ${nf(q, 1)} Mvar. ¿Cuál es su factor de potencia?`, answer: ({ p, q }) => p / Math.hypot(p, q),
    hint: 'Calcula primero la potencia aparente: S² = P² + Q².', solution: ({ p, q }) => `${p} / √(${p}² + ${nf(q, 1)}²)`,
  },
  {
    id: 'giro-gondola', lesson: 'control', unit: 's', digits: 0, data: { a: [12, 18, 24, 30, 45] },
    text: ({ a }) => `La góndola gira a ${nf(YAW.rate, 1)}° por segundo. ¿Cuánto tarda en corregir ${a}°?`, answer: ({ a }) => a / YAW.rate,
    hint: 'Divide el ángulo entre la velocidad.', solution: ({ a }) => `t = ${a} / ${nf(YAW.rate, 1)}`,
  },
  {
    id: 'proporcional', lesson: 'control', unit: '°', digits: 2, data: { e: [1, 2, 3, 4], g: [0.5, 0.6, 0.8] },
    text: ({ e, g }) => `El generador gira ${e} rad/s más rápido de lo debido. Con Kp = ${nf(CONTROL.pitchKp, 4)} rad por rad/s y un factor G = ${nf(g, 1)}, ¿cuántos grados de paso pide la parte proporcional?`, answer: ({ e, g }) => (g * CONTROL.pitchKp * e) / DEG,
    hint: 'G · Kp · e da radianes. Multiplica por 180/π.', solution: ({ e, g }) => `${nf(g, 1)} · ${nf(CONTROL.pitchKp, 4)} · ${e} · 180/π`,
  },
  {
    id: 'momento-torre', lesson: 'estructura', unit: 'MN·m', digits: 1, data: { t: [250, 370, 480, 620, 750] },
    text: ({ t }) => `El viento empuja la góndola con ${t} kN en lo alto de una torre de ${nf(NREL.towerHeight, 1)} m. ¿Qué momento flector soporta la base?`, answer: ({ t }) => (t * NREL.towerHeight) / 1e3,
    hint: 'Momento es fuerza por distancia. Pasa los kilonewtons a meganewtons.', solution: ({ t }) => `M = ${t}/1.000 · ${nf(NREL.towerHeight, 1)}`,
  },
  {
    id: 'hooke', lesson: 'estructura', unit: '%', digits: 3, data: { s: [40, 63, 84, 105], e: [40, 70, 210] },
    text: ({ s, e }) => `Un material con módulo de Young de ${e} GPa soporta ${s} MPa. ¿Cuál es su deformación unitaria, en tanto por ciento?`, answer: ({ s, e }) => s / (e * 1e3) * 100,
    hint: 'ε = σ/E, con las dos en la misma unidad: 1 GPa son 1.000 MPa. Después multiplica por 100.', solution: ({ s, e }) => `ε = ${s} / ${nf(e * 1e3)} · 100`,
  },
  {
    id: 'turbulencia', lesson: 'operacion', unit: 'm/s', digits: 2, data: { v: [8, 10, 12, 15, 18], i: [0.12, 0.14, 0.16] },
    text: ({ v, i }) => `En un lugar con intensidad de referencia de ${nf(i, 2)}, ¿cuál es la desviación típica del viento cuando la media es de ${v} m/s?`, answer: ({ v, i }) => sigma(i, v),
    hint: 'Usa σ = I_ref · (0,75v + 5,6).', solution: ({ v, i }) => `σ = ${nf(i, 2)} · (0,75 · ${v} + 5,6)`,
  },
  {
    id: 'temperatura', lesson: 'operacion', unit: '°C', digits: 0, data: { q: [60, 90, 120, 135], h: [2.5, 3, 3.3] },
    text: ({ q, h }) => `El aceite recibe ${q} kW de calor y su refrigeración evacua ${nf(h, 1)} kW por cada grado por encima del ambiente, que está a 20 °C. ¿A qué temperatura se estabiliza?`, answer: ({ q, h }) => 20 + q / h,
    hint: 'Se estabiliza cuando sale tanto calor como entra. Calcula primero cuántos grados hacen falta y suma el ambiente.', solution: ({ q, h }) => `T = 20 + ${q}/${nf(h, 1)}`,
  },
  {
    id: 'factor-capacidad', lesson: 'energia', unit: '%', digits: 1, data: { e: [9.5, 12, 14.5, 17, 20] },
    text: ({ e }) => `Una turbina de 5 MW ha entregado ${nf(e, 1)} GWh en un año. ¿Cuál es su factor de capacidad, en tanto por ciento?`, answer: ({ e }) => (100 * e * 1e3) / (5 * HOURS),
    hint: 'Divide entre lo que daría a plena potencia durante 8.766 horas. 1 GWh son 1.000 MWh.', solution: ({ e }) => `FC = ${nf(e * 1e3)} / (5 · 8.766) · 100`,
  },
  {
    id: 'energia-anual', lesson: 'energia', unit: 'GWh', digits: 1, data: { p: [2, 3, 5], c: [25, 30, 35, 42] },
    text: ({ p, c }) => `¿Cuánta energía produce en un año una turbina de ${p} MW con un factor de capacidad del ${c} %?`, answer: ({ p, c }) => (p * HOURS * c) / 1e5,
    hint: 'Potencia por 8.766 horas y por el factor de capacidad como fracción. Pasa el resultado de MWh a GWh.', solution: ({ p, c }) => `E = ${p} · 8.766 · ${nf(c / 100, 2)} / 1.000`,
  },
  {
    id: 'vida-fatiga', lesson: 'mantenimiento', unit: '', digits: 2, data: { s: [5, 8, 10, 15, 20], m: [4, 10] },
    text: ({ s, m }) => `Una mejora del control baja un ${s} % la carga equivalente de una pieza ${m === 4 ? 'de acero soldado (m = 4)' : 'de fibra de vidrio (m = 10)'}. ¿Por cuánto se multiplica su vida a fatiga?`, answer: ({ s, m }) => (1 - s / 100) ** -m,
    hint: 'La vida cambia con (S₁/S₂) elevado a m. Si la carga baja un 10 %, S₂ = 0,9·S₁.', solution: ({ s, m }) => `(1/${nf(1 - s / 100, 2)})^${m}`,
  },
  {
    id: 'disponibilidad', lesson: 'mantenimiento', unit: '%', digits: 1, margin: 0.002, data: { f: [1200, 1800, 2500, 4000], r: [40, 75, 120] },
    text: ({ f, r }) => `Una turbina funciona de media ${nf(f)} horas entre averías y cada reparación la detiene ${r} horas. ¿Cuál es su disponibilidad, en tanto por ciento?`, answer: ({ f, r }) => (100 * f) / (f + r),
    hint: 'Divide el tiempo en marcha entre el total, que incluye la reparación.', solution: ({ f, r }) => `D = ${nf(f)} / (${nf(f)} + ${r}) · 100`,
  },
];

export interface Problem { exercise: Exercise; d: Data }
/** Elige los datos de un ejercicio, distintos de los anteriores si se dan. */
export function draw(exercise: Exercise, previous?: Data): Problem {
  const pick = () => Object.fromEntries(Object.entries(exercise.data).map(([k, v]) => [k, v[Math.floor(Math.random() * v.length)]]));
  let d = pick();
  for (let i = 0; previous && i < 20 && Object.keys(d).every((k) => d[k] === previous[k]); i++) d = pick();
  return { exercise, d };
}

/** Lee un número escrito a mano. El punto puede ser decimal o de millares, así que a veces hay dos lecturas posibles. */
export function readings(text: string): number[] {
  const t = text.trim().replace(/[\s\u00a0]/g, '').replace('−', '-');
  if (!/^[+-]?[\d.,]*\d[\d.,]*$/.test(t)) return [];
  const spanish = t.replace(/\./g, '').replace(',', '.'), plain = t.replace(',', '.');
  return [...new Set([spanish, plain].map(Number).filter(Number.isFinite))];
}
/** Correcto con un margen del 2 % o media unidad de la última cifra pedida. */
export function grade({ exercise, d }: Problem, text: string): boolean {
  const right = exercise.answer(d), margin = Math.max(Math.abs(right) * (exercise.margin ?? 0.02), 0.5 * 10 ** -exercise.digits);
  return readings(text).some((v) => Math.abs(v - right) <= margin + 1e-12);
}
