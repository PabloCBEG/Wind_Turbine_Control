// Convierte los ficheros originales de NREL/ROSCO en src/model/nrel5mw.json.
import { readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('../data/nrel-5mw/', import.meta.url);
const read = (f) => readFileSync(new URL(f, dir), 'utf8').split(/\r?\n/);
const nums = (l) => l.trim().split(/\s+/).map(Number);
const isData = (l) => /^\s*-?\d\.\d+E[+-]\d+/.test(l);

const elasto = read('NRELOffshrBsline5MW_Onshore_ElastoDyn.dat');
const param = (name) => {
  const line = elasto.find((l) => new RegExp(`^\\s*\\S+\\s+${name.replace(/[()]/g, '\\$&')}\\s+-`).test(l));
  if (!line) throw new Error(`Falta ${name}`);
  return Number(line.trim().split(/\s+/)[0]);
};

const airfoilNames = ['Cylinder1', 'Cylinder2', 'DU40_A17', 'DU35_A17', 'DU30_A17', 'DU25_A17', 'DU21_A17', 'NACA64_A17'];
const N = 40; // puntos por cara, distribución coseno
/** Interpola y(x) en una cara ordenada del borde de ataque al de salida. */
function side(points, x) {
  let i = points.findIndex((p) => p[0] >= x);
  if (i <= 0) i = 1;
  const [x0, y0] = points[i - 1], [x1, y1] = points[i];
  return x1 === x0 ? y0 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
}
const airfoils = airfoilNames.map((name) => {
  const pts = read(`airfoils/${name}_coords.txt`).slice(8).filter((l) => /^\s*-?\d/.test(l)).map(nums);
  const le = pts.reduce((m, p, i) => (p[0] < pts[m][0] ? i : m), 0);
  const upper = pts.slice(0, le + 1).reverse(), lower = pts.slice(le);
  const round = (v) => Math.round(v * 1e5) / 1e5;
  const xs = Array.from({ length: N + 1 }, (_, i) => (1 - Math.cos((Math.PI * i) / N)) / 2);
  return { name, x: xs.map(round), upper: xs.map((x) => round(side(upper, x))), lower: xs.map((x) => round(side(lower, x))) };
});

const hubRadius = param('HubRad');
const blade = read('NRELOffshrBsline5MW_AeroDyn_blade.dat').filter(isData).map(nums)
  .filter((r) => Math.abs(r[0] - 61.4999) > 1e-6)
  .map((r) => ({ r: +(r[0] + hubRadius).toFixed(4), twist: r[4], chord: r[5], airfoil: r[6] - 1 }));
const tower = read('NRELOffshrBsline5MW_Onshore_ElastoDyn_Tower.dat').filter(isData).map(nums)
  .map(([h, massPerLength, stiffness]) => ({ h, massPerLength, stiffness }));

// Estructura de la pala: posición (0 raíz, 1 punta), giro estructural (°), masa (kg/m) y rigidez a flexión en las dos direcciones (N·m²).
const structure = read('NRELOffshrBsline5MW_Blade.dat'), massFactor = Number(structure.find((l) => /AdjBlMs/.test(l)).trim().split(/\s+/)[0]);
const beam = structure.filter((l) => isData(l) && l.trim().split(/\s+/).length === 5).map(nums)
  .map(([x, twist, mass, flap, edge]) => ({ x: +x.toFixed(6), twist, mass: +(mass * massFactor).toFixed(3), flap, edge }));

// Forma del primer modo de flexión (coeficientes de x² a x⁶) y su amortiguamiento estructural, en tanto por uno.
const flapShape = [2, 3, 4, 5, 6].map((k) => Number(structure.find((l) => l.includes(`BldFl1Sh(${k})`)).trim().split(/\s+/)[0]));
const flapDamping = Number(structure.find((l) => l.includes('BldFlDmp(1)')).trim().split(/\s+/)[0]) / 100;

// Polares: ángulo de ataque (°), sustentación y resistencia.
const polars = airfoilNames.map((name) => {
  const lines = read(`airfoils/${name}.dat`), k = lines.findIndex((l) => /NumAlf/.test(l));
  const rows = lines.slice(k + 1).filter((l) => /^\s*-?\d/.test(l)).slice(0, parseInt(lines[k])).map(nums);
  return { alpha: rows.map((r) => r[0]), cl: rows.map((r) => r[1]), cd: rows.map((r) => r[2]) };
});

const discon = read('DISCON.IN');
const control = (name) => Number(discon.find((l) => l.includes(`! ${name}`)).trim().split(/\s+/)[0]);

const out = {
  tipRadius: param('TipRad'), hubRadius, precone: -param('PreCone(1)'), overhang: -param('OverHang'),
  shaftTilt: -param('ShftTilt'), towerToShaft: param('Twr2Shft'), towerHeight: param('TowerHt'),
  hubMass: param('HubMass'), hubInertia: param('HubIner'), nacelleMass: param('NacMass'),
  generatorInertia: param('GenIner'), drivetrainInertia: control('WE_Jtot'), generatorEfficiency: control('VS_GenEff') / 100, gearRatio: param('GBRatio'), ratedRotorSpeed: param('RotSpeed'),
  torsionStiffness: param('DTTorSpr'), torsionDamping: param('DTTorDmp'), blade, beam, flapShape, flapDamping, tower, airfoils, polars,
};
writeFileSync(new URL('../src/model/nrel5mw.json', import.meta.url), JSON.stringify(out) + '\n');
console.log(`palas: ${blade.length} secciones; torre: ${tower.length}; perfiles: ${airfoils.length}`);

// Tabla Cp/Ct de ROSCO: solo se usa en las pruebas, como referencia independiente de nuestra aerodinámica.
const table = read('Cp_Ct_Cq.NREL5MW.txt');
const block = (title, n) => table.slice(table.findIndex((l) => title.test(l)) + 1).filter((l) => l.trim() && !l.startsWith('#')).slice(0, n).map(nums);
const pitch = block(/Pitch angle vector/, 1)[0], tsr = block(/TSR vector/, 1)[0];
writeFileSync(new URL('../tests/rosco-cp.json', import.meta.url),
  JSON.stringify({ pitch, tsr, cp: block(/Power coeff/, tsr.length), ct: block(/Thrust coeff/, tsr.length) }) + '\n');
