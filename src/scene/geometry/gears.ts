import * as THREE from 'three';

const PRESSURE_ANGLE = (20 * Math.PI) / 180;
const inv = (a: number) => Math.tan(a) - a;

/** Medio espesor angular de un diente de evolvente a un radio dado. */
function halfTooth(teeth: number, module: number, radius: number): number {
  const pitch = (teeth * module) / 2;
  const base = pitch * Math.cos(PRESSURE_ANGLE);
  const a = Math.acos(Math.min(1, base / Math.max(radius, base)));
  return Math.PI / (2 * teeth) + inv(PRESSURE_ANGLE) - inv(a);
}

/** Contorno de una rueda exterior; el diente 0 está centrado en el ángulo 0. */
function externalOutline(teeth: number, module: number): THREE.Vector2[] {
  const rp = (teeth * module) / 2, ra = rp + module, rf = rp - 1.25 * module;
  const base = rp * Math.cos(PRESSURE_ANGLE);
  const start = Math.max(rf, base);
  const flank = [0, 0.3, 0.65, 1].map((t) => start + (ra - start) * t);
  const pts: THREE.Vector2[] = [];
  const add = (r: number, a: number) => pts.push(new THREE.Vector2(r * Math.cos(a), r * Math.sin(a)));
  for (let i = 0; i < teeth; i++) {
    const c = (2 * Math.PI * i) / teeth;
    add(rf, c - halfTooth(teeth, module, start));
    flank.forEach((r) => add(r, c - halfTooth(teeth, module, r)));
    [...flank].reverse().forEach((r) => add(r, c + halfTooth(teeth, module, r)));
    add(rf, c + halfTooth(teeth, module, start));
  }
  return pts;
}

/** Contorno interior de una corona; el diente 0 (material) está centrado en el ángulo 0. */
function internalOutline(teeth: number, module: number): THREE.Vector2[] {
  const rp = (teeth * module) / 2, tip = rp - module, root = rp + 1.25 * module;
  const pts: THREE.Vector2[] = [];
  const add = (r: number, a: number) => pts.push(new THREE.Vector2(r * Math.cos(a), r * Math.sin(a)));
  // El hueco de una corona tiene el perfil del diente de una rueda exterior con el mismo número de dientes.
  const half = (r: number) => Math.PI / teeth - halfTooth(teeth, module, r);
  const radii = [0, 0.35, 0.7, 1].map((t) => tip + (root - tip) * t);
  for (let i = 0; i < teeth; i++) {
    const c = (2 * Math.PI * i) / teeth;
    [...radii].reverse().forEach((r) => add(r, c - half(r)));
    radii.forEach((r) => add(r, c + half(r)));
  }
  return pts;
}

/** Extruye en X (eje de giro). El ángulo 0 queda en −Z y crece hacia +Y, igual que un giro positivo en X. */
function extrudeAlongX(shape: THREE.Shape, width: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, curveSegments: 48 });
  g.translate(0, 0, -width / 2);
  g.rotateY(Math.PI / 2);
  return g;
}

const circleHole = (r: number) => new THREE.Path().absarc(0, 0, r, 0, Math.PI * 2, true);

export function externalGear(teeth: number, module: number, width: number, bore: number, lightening = 0) {
  const shape = new THREE.Shape(externalOutline(teeth, module));
  if (bore > 0) shape.holes.push(circleHole(bore));
  const rp = (teeth * module) / 2;
  for (let i = 0; i < lightening; i++) {
    const a = (2 * Math.PI * (i + 0.5)) / lightening;
    const mid = (bore + rp - 1.25 * module) / 2, r = (rp - bore) * 0.24;
    shape.holes.push(new THREE.Path().absarc(mid * Math.cos(a), mid * Math.sin(a), r, 0, Math.PI * 2, true));
  }
  return extrudeAlongX(shape, width);
}

export function internalGear(teeth: number, module: number, width: number, outerRadius: number) {
  const shape = new THREE.Shape().absarc(0, 0, outerRadius, 0, Math.PI * 2, false) as unknown as THREE.Shape;
  shape.holes.push(new THREE.Path(internalOutline(teeth, module).reverse()));
  return extrudeAlongX(shape, width);
}

/** Posición (y, z) de un punto a radio r y ángulo a, con el mismo convenio que las ruedas. */
export const polar = (r: number, a: number): [number, number] => [r * Math.sin(a), -r * Math.cos(a)];
