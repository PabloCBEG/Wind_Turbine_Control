import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NREL, towerSections } from '../../model/turbine';

type P2 = [number, number];

/** Sólido de revolución alrededor de X. Perfil cerrado [x, radio]. */
export function revolveX(profile: P2[], segments = 64): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry([...profile, profile[0]].map(([x, r]) => new THREE.Vector2(r, x)), segments);
  g.rotateZ(-Math.PI / 2); // Y (eje del torno) pasa a X
  return flat(g);
}
/** Sólido de revolución alrededor de Y. Perfil cerrado [radio, y]. */
export function revolveY(profile: P2[], segments = 64): THREE.BufferGeometry {
  return flat(new THREE.LatheGeometry([...profile, profile[0]].map(([r, y]) => new THREE.Vector2(r, y)), segments));
}
/** Normales suaves en la curva y aristas vivas en el perfil. */
function flat(g: THREE.BufferGeometry) {
  g.deleteAttribute('uv');
  const n = g.toNonIndexed();
  n.computeVertexNormals();
  const p = n.getAttribute('position'), nor = n.getAttribute('normal');
  // Agrupa por posición y dirección para suavizar solo entre caras casi paralelas.
  const map = new Map<string, number[]>();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    const l = map.get(k); if (l) l.push(i); else map.set(k, [i]);
  }
  const out = new Float32Array(p.count * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), s = new THREE.Vector3();
  for (const list of map.values()) for (const i of list) {
    a.fromBufferAttribute(nor, i); s.set(0, 0, 0);
    for (const j of list) { b.fromBufferAttribute(nor, j); if (a.dot(b) > 0.8) s.add(b); }
    s.normalize(); out.set([s.x, s.y, s.z], i * 3);
  }
  n.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return n;
}
export const smooth = flat;

export const tubeX = (x0: number, x1: number, r: number, bore = 0, seg = 48) =>
  revolveX([[x0, bore], [x0, r], [x1, r], [x1, bore]], seg);
export const tubeY = (y0: number, y1: number, r: number, bore = 0, seg = 48) =>
  revolveY([[bore, y0], [r, y0], [r, y1], [bore, y1]], seg);

export function box(w: number, h: number, d: number, x = 0, y = 0, z = 0) {
  const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g;
}
export function at(g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
  return g;
}
export function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const clean = list.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k);
    return n;
  });
  return mergeGeometries(clean)!;
}
/** Invierte la orientación de las caras: convierte una superficie en la pared interior de un hueco. */
export function flip(g: THREE.BufferGeometry) {
  const n = g.index ? g.toNonIndexed() : g, p = n.getAttribute('position'), q = n.getAttribute('normal');
  for (let i = 0; i < p.count; i += 3) for (const a of [p, q]) {
    const t = [a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)];
    a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2)); a.setXYZ(i + 2, t[0], t[1], t[2]);
  }
  for (let i = 0; i < q.count; i++) q.setXYZ(i, -q.getX(i), -q.getY(i), -q.getZ(i));
  return n;
}
/** Pernos repartidos en un círculo alrededor de X. */
export function boltsX(x: number, radius: number, count: number, r: number, len: number) {
  return Array.from({ length: count }, (_, i) => {
    const a = (2 * Math.PI * i) / count, g = new THREE.CylinderGeometry(r, r, len, 6);
    return at(g, x, radius * Math.sin(a), -radius * Math.cos(a), 0, 0, Math.PI / 2);
  });
}

/** Torre: tubo cónico hueco con diámetros y espesores deducidos de los datos de NREL, en tres tramos. */
export function towerGeometry(from: number, to: number): THREE.BufferGeometry {
  const H = NREL.towerHeight;
  const sample = (y: number) => {
    const u = (y / H) * (towerSections.length - 1), i = Math.min(towerSections.length - 2, Math.floor(u)), t = u - i;
    const a = towerSections[i], b = towerSections[i + 1];
    return { r: a.outerRadius + (b.outerRadius - a.outerRadius) * t, e: a.thickness + (b.thickness - a.thickness) * t };
  };
  const ys = [0, 0.25, 0.5, 0.75, 1].map((t) => (from + (to - from) * t) * H);
  const outer = ys.map((y): P2 => [sample(y).r, y]);
  const inner = [...ys].reverse().map((y): P2 => [sample(y).r - sample(y).e, y]);
  return revolveY([...outer, ...inner], 96);
}

/** Cuerpo del buje: esfera de fundición con tres caras planas donde se atornillan los rodamientos de paso. */
export function hubGeometry(): THREE.BufferGeometry {
  const radius = 2.32, face = NREL.hubRadius;
  const make = (R: number, f: number) => {
    const g = new THREE.SphereGeometry(R, 120, 80), p = g.getAttribute('position'), v = new THREE.Vector3();
    g.rotateZ(Math.PI / 2);
    const axes = [0, 1, 2].map((k) => new THREE.Vector3(0, Math.cos((k * 2 * Math.PI) / 3), Math.sin((k * 2 * Math.PI) / 3)));
    axes.push(new THREE.Vector3(1, 0, 0)); // cara de unión con el eje lento
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      axes.forEach((a, k) => { const lim = k === 3 ? f + 0.55 : f, d = v.dot(a); if (d > lim) v.addScaledVector(a, lim - d); });
      p.setXYZ(i, v.x, v.y, v.z);
    }
    return g;
  };
  return merge([smooth(make(radius, face)), flip(smooth(make(radius - 0.14, face - 0.14)))]); // pared de 14 cm
}

/** Carcasa cerrada de doble pared obtenida al desplazar secciones de superelipse a lo largo de X. */
export function nacelleCover(): THREE.BufferGeometry {
  const st = [ // x, semiancho, y inferior, y superior
    [-2.35, 1.75, 0.75, 4.35], [-2.2, 2.05, 0.45, 4.65], [-1.6, 2.3, 0.22, 4.86], [0, 2.4, 0.16, 4.95],
    [7.4, 2.4, 0.16, 4.95], [9.4, 2.3, 0.5, 4.9], [10.5, 2.12, 0.95, 4.75], [10.72, 1.9, 1.2, 4.5],
  ];
  const seg = 72, wall = 0.07;
  const surface = (inset: number, reverse: boolean) => {
    const pos: number[] = [], idx: number[] = [];
    st.forEach(([x, w, y0, y1], i) => {
      const xx = i === 0 ? x + inset : i === st.length - 1 ? x - inset : x;
      for (let j = 0; j < seg; j++) {
        const a = (2 * Math.PI * j) / seg, c = Math.cos(a), s = Math.sin(a), e = 2 / 5.5;
        const hw = w - inset, hh = (y1 - y0) / 2 - inset;
        pos.push(xx, (y0 + y1) / 2 + hh * Math.sign(s) * Math.abs(s) ** e, hw * Math.sign(c) * Math.abs(c) ** e);
      }
    });
    for (let i = 0; i < st.length - 1; i++) for (let j = 0; j < seg; j++) {
      const a = i * seg + j, b = i * seg + ((j + 1) % seg), c = a + seg, d = b + seg;
      idx.push(a, b, c, b, d, c);
    }
    [0, st.length - 1].forEach((i) => {
      const [x, , y0, y1] = st[i], center = pos.length / 3;
      pos.push(i === 0 ? x + inset : x - inset, (y0 + y1) / 2, 0);
      for (let j = 0; j < seg; j++) {
        const a = i * seg + j, b = i * seg + ((j + 1) % seg);
        if (i === 0) idx.push(center, b, a); else idx.push(center, a, b);
      }
    });
    if (!reverse) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    return smooth(g);
  };
  return merge([surface(0, false), surface(wall, true)]);
}
