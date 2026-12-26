import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { CameraControls } from '@react-three/drei';
import * as THREE from 'three';
import { DEG, hubHeight } from '../model/turbine';
import { live } from '../ui/lab';
import { useStore, type View } from '../ui/store';

/** Encuadres predefinidos: centro y radio (m) en el marco de la góndola, y dirección desde la que se mira. */
const VIEWS: Record<View, { center: [number, number, number]; radius: number; from: [number, number, number]; fixed?: boolean }> = {
  conjunto: { center: [0, 79, 0], radius: 90, from: [-1, 0.12, 0.75] },
  rotor: { center: [-5, hubHeight, 0], radius: 66, from: [-1, 0.1, 1.05] },
  buje: { center: [-5, hubHeight, 0], radius: 5, from: [-1, 0.35, 0.8] },
  gondola: { center: [3.2, 90, 0], radius: 8.2, from: [0.12, 0.42, 1] },
  multiplicadora: { center: [2.8, 89.3, 0], radius: 2.3, from: [-0.42, 0.42, 1] },
  generador: { center: [7.5, 89.5, 0], radius: 2.1, from: [-0.5, 0.45, 1] },
  base: { center: [0, 2, 0], radius: 7.5, from: [-0.8, 0.4, 1], fixed: true },
};

export function CameraRig() {
  const controls = useRef<CameraControls>(null);
  const { scene, size } = useThree();
  const view = useStore((s) => s.view);

  useEffect(() => {
    const c = controls.current; if (!c) return;
    const s = useStore.getState(), smooth = view.n > 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    let center: THREE.Vector3, radius: number, dir: THREE.Vector3;
    if (view.name === 'pieza') {
      const box = new THREE.Box3();
      scene.updateMatrixWorld(true);
      scene.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.userData.part === s.selected) box.expandByObject(o, true); });
      if (box.isEmpty()) return;
      const sphere = box.getBoundingSphere(new THREE.Sphere());
      center = sphere.center; radius = Math.max(sphere.radius, 0.6);
      dir = c.getPosition(new THREE.Vector3()).sub(c.getTarget(new THREE.Vector3()));
    } else {
      const v = VIEWS[view.name], up = s.explode, turn = new THREE.Vector3(0, 1, 0), a = v.fixed ? 0 : -(live.frame?.sample.heading ?? 0) * DEG;
      center = new THREE.Vector3(...v.center); dir = new THREE.Vector3(...v.from);
      radius = v.radius * (1 + up * (v.radius < 20 && !v.fixed ? 0.9 : 0.1));
      if (up && !v.fixed && v.radius < 20) center.add(new THREE.Vector3(view.name === 'generador' ? 7.5 : view.name === 'buje' ? -8 : 2.5, 5, 0).multiplyScalar(up));
      center.applyAxisAngle(turn, a); dir.applyAxisAngle(turn, a);
    }
    dir.normalize();
    const cam = c.camera as THREE.PerspectiveCamera, half = Math.min(cam.fov * DEG, 2 * Math.atan(Math.tan((cam.fov * DEG) / 2) * cam.aspect)) / 2;
    const p = center.clone().addScaledVector(dir, (radius / Math.sin(half)) * 1.02);
    p.y = Math.max(p.y, 0.6);
    void c.setLookAt(p.x, p.y, p.z, center.x, center.y, center.z, smooth);
    // Recalcula también al girar el móvil o cambiar el tamaño de forma apreciable.
  }, [view, scene, Math.round((size.width / size.height) * 4)]);

  return <CameraControls ref={controls} makeDefault minDistance={1.2} maxDistance={700} maxPolarAngle={Math.PI * 0.62} smoothTime={0.45} dollyToCursor />;
}
export const CAMERA = { fov: 32, near: 0.15, far: 12000, position: [-300, 110, 230] as [number, number, number] };
