import * as THREE from 'three';
import { SYSTEMS, type SystemId } from '../content/parts';
import { NREL } from '../model/turbine';
import type { Mode } from '../ui/store';

export type Finish = 'pintura' | 'acero' | 'fundicion' | 'cobre' | 'chapa' | 'goma' | 'hormigon' | 'armario' | 'aluminio';
const REAL: Record<Finish, [color: string, metalness: number, roughness: number]> = {
  pintura: ['#e9ecec', 0, 0.42], acero: ['#aeb4b8', 0.85, 0.34], fundicion: ['#4d565b', 0.45, 0.6],
  cobre: ['#c4703a', 0.9, 0.32], chapa: ['#6b7075', 0.7, 0.5], goma: ['#23282b', 0, 0.8],
  hormigon: ['#a5a196', 0, 0.95], armario: ['#cfd4d3', 0.1, 0.55], aluminio: ['#c9ced0', 0.8, 0.45],
};
export type Look = 'normal' | 'hover' | 'selected' | 'ghost' | 'shell';

/** Plano de corte compartido; la escena lo orienta con la góndola en cada fotograma. */
export const cutPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);

/**
 * Dobla la pala en la tarjeta gráfica con la forma del primer modo de NREL; el motor da el desplazamiento de la punta. Los materiales se
 * comparten entre las tres palas, así que el valor se cambia justo antes de dibujar cada una.
 */
type Bendable = THREE.Material & { uniformsNeedUpdate?: boolean };
function bendable<M extends THREE.Material>(m: M): M {
  const uBend = { value: new THREE.Vector2() };
  m.userData.bend = uBend;
  m.customProgramCacheKey = () => 'pala';
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uBend = uBend;
    const [a, b, c, d, e] = NREL.flapShape.map((v) => v.toFixed(5));
    shader.vertexShader = `uniform vec2 uBend;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
      float s = clamp((position.y - ${NREL.hubRadius.toFixed(3)}) / ${(NREL.tipRadius - NREL.hubRadius).toFixed(3)}, 0.0, 1.0);
      transformed.xz += uBend * s * s * (${a} + s * (${b} + s * (${c} + s * (${d} + s * ${e}))));`);
  };
  return m;
}
export function setBend(m: Bendable, [x, z]: readonly [number, number]) {
  if (!m.userData.bend) return;
  m.userData.bend.value.set(x, z); m.uniformsNeedUpdate = true;
}
export const bendingDepth = bendable(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));

const cache = new Map<string, THREE.Material>();

export function material(finish: Finish, system: SystemId, mode: Mode, look: Look, cut: boolean, bends = false): THREE.Material {
  const key = [finish, system, mode, look, cut, bends].join();
  const found = cache.get(key);
  if (found) return found;
  const [color, metalness, roughness] = REAL[finish];
  const c = new THREE.Color(color);
  if (mode === 'ingenieria') c.lerp(new THREE.Color(SYSTEMS[system].color), finish === 'cobre' ? 0.15 : 0.6);
  const m = new THREE.MeshStandardMaterial({
    color: c, metalness: mode === 'ingenieria' ? metalness * 0.35 : metalness, roughness, side: THREE.FrontSide,
  });
  if (cut) m.clippingPlanes = [cutPlane];
  if (look === 'hover') { m.emissive.set('#1f7fd1'); m.emissiveIntensity = 0.22; }
  if (look === 'selected') { m.color.lerp(new THREE.Color('#1c86e0'), 0.75); m.emissive.set('#1565ab'); m.emissiveIntensity = 0.18; }
  if (look === 'shell' || look === 'ghost') {
    m.transparent = true; m.depthWrite = false; m.opacity = look === 'ghost' ? 0.03 : 0.2;
    m.metalness = 0;
  }
  if (bends) bendable(m);
  cache.set(key, m);
  return m;
}

/** Tapa del corte: al ver las caras interiores de un sólido cerrado con color plano, la pared parece maciza. */
export function capMaterial(system: SystemId, bends = false): THREE.Material {
  const key = `cap-${system}-${bends}`;
  const found = cache.get(key);
  if (found) return found;
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(SYSTEMS[system].color).lerp(new THREE.Color('#1b2a33'), 0.35), side: THREE.BackSide, clippingPlanes: [cutPlane] });
  if (bends) bendable(m);
  cache.set(key, m);
  return m;
}
