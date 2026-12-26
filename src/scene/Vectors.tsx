import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { flapShape, stationRadius } from '../engine/aero';
import { synchronousSpeed } from '../engine/generator';
import { DEG, GENERATOR, hubHeight, NREL } from '../model/turbine';
import { live, simTime, useLab } from '../ui/lab';
import { useStore } from '../ui/store';
import { Label } from './Guides';

/** Escalas del dibujo: metros en pantalla por unidad física. Se indican en la leyenda. */
export const SCALE = { force: 1 / 500, wind: 1 } as const;
export const COLORS = { normal: '#257de0', tangential: '#f47230', wind: '#00806b', north: '#d6402f', south: '#257de0' } as const;

/** Flecha unitaria a lo largo de +Y formada por dos mallas instanciadas: el astil se estira y la punta conserva su forma. */
function useArrows(count: number, color: string, radius: number) {
  const arrows = useMemo(() => {
    const material = new THREE.MeshBasicMaterial({ color, toneMapped: false });
    const shaft = new THREE.InstancedMesh(new THREE.CylinderGeometry(radius, radius, 1, 8).translate(0, 0.5, 0), material, count);
    const head = new THREE.InstancedMesh(new THREE.ConeGeometry(radius * 3.2, radius * 9, 12).translate(0, -radius * 4.5, 0), material, count);
    for (const m of [shaft, head]) { m.frustumCulled = false; m.raycast = () => {}; }
    const o = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), HEAD = radius * 9;
    const place = (i: number, x: number, y: number, z: number, dx: number, dy: number, dz: number) => {
      const length = Math.hypot(dx, dy, dz), visible = length > 1e-3;
      if (visible) dir.set(dx / length, dy / length, dz / length); else dir.set(0, 1, 0);
      o.quaternion.setFromUnitVectors(up, dir);
      o.position.set(x, y, z); o.scale.set(visible ? 1 : 0, Math.max(0, length - Math.min(length, HEAD)), visible ? 1 : 0); o.updateMatrix(); shaft.setMatrixAt(i, o.matrix);
      o.position.set(x + dx, y + dy, z + dz); o.scale.setScalar(visible ? Math.min(1, length / HEAD) : 0); o.updateMatrix(); head.setMatrixAt(i, o.matrix);
    };
    return { shaft, head, place, commit: () => { shaft.instanceMatrix.needsUpdate = head.instanceMatrix.needsUpdate = true; } };
  }, [count, color, radius]);
  useEffect(() => () => { arrows.shaft.geometry.dispose(); arrows.head.geometry.dispose(); (arrows.shaft.material as THREE.Material).dispose(); }, [arrows]);
  return arrows;
}

/** Fuerza aerodinámica por metro de pala en cada sección, separada en empuje y fuerza de giro. */
export function BladeForces({ blade }: { blade: number }) {
  const show = useStore((s) => s.vectors && s.explode < 0.02 && !s.hidden.palas);
  const normal = useArrows(stationRadius.length, COLORS.normal, 0.2), tangential = useArrows(stationRadius.length, COLORS.tangential, 0.2);
  useFrame(() => {
    const sections = live.frame?.sections[blade];
    if (!show || !sections) return;
    const tip = live.frame!.sample.flap[blade];
    sections.forEach((s, i) => {
      normal.place(i, tip * SHAPES[i], stationRadius[i], 0, s.normal * SCALE.force, 0, 0);
      tangential.place(i, tip * SHAPES[i], stationRadius[i], 0, 0, 0, s.tangential * SCALE.force);
    });
    normal.commit(); tangential.commit();
  });
  return (
    <group visible={show} userData={{ forces: blade }}>
      <primitive object={normal.shaft} /><primitive object={normal.head} /><primitive object={tangential.shaft} /><primitive object={tangential.head} />
    </group>
  );
}

const SHAPES = stationRadius.map(flapShape);
const HEIGHTS = Array.from({ length: 12 }, (_, i) => 10 + i * 13);
const UPWIND = -45;
/** Perfil vertical del viento que entra en el rotor. */
export function WindProfile() {
  const view = useStore((s) => s.view.name), show = useStore((s) => s.vectors && s.explode < 0.02) && (view === 'conjunto' || view === 'rotor');
  const shear = useLab((s) => s.inputs.shear);
  const turn = useRef<THREE.Group>(null);
  const arrows = useArrows(HEIGHTS.length, COLORS.wind, 0.32);
  useFrame(() => {
    if (!show || !live.frame) return;
    const speed = live.frame.sample.wind; turn.current!.rotation.y = -live.frame.sample.direction * DEG;
    HEIGHTS.forEach((h, i) => arrows.place(i, UPWIND, h, 0, speed * (h / hubHeight) ** shear * SCALE.wind, 0, 0));
    arrows.commit();
  });
  return (
    <group ref={turn} visible={show} userData={{ wind: true }}>
      <primitive object={arrows.shaft} /><primitive object={arrows.head} />
      {show && <Label position={[UPWIND, hubHeight + NREL.tipRadius + 10, 0]} text="Viento" />}
    </group>
  );
}

const POINTS = 48, GAP_RADIUS = 0.42, FLUX = 0.24;
/**
 * Campo magnético del entrehierro, dibujado en el frente del generador. La red impone su valor y su velocidad:
 * reparto senoidal de seis polos que gira a la velocidad de sincronismo, en el sentido del eje rápido.
 */
export function FieldWave() {
  const visible = useStore((s) => s.vectors && s.explode < 0.02 && s.view.name === 'generador');
  const connected = useLab((s) => !!s.frame?.sample.generator.connected), show = visible && connected;
  const out = useArrows(POINTS, COLORS.north, 0.006), into = useArrows(POINTS, COLORS.south, 0.006);
  useFrame(() => {
    if (!show || !live.frame) return;
    const angle = -synchronousSpeed * simTime();
    for (let i = 0; i < POINTS; i++) {
      const a = (i / POINTS) * 2 * Math.PI, b = Math.cos((GENERATOR.poles / 2) * (a - angle)), y = Math.cos(a), z = Math.sin(a), l = Math.abs(b) * FLUX;
      out.place(i, 0, GAP_RADIUS * y, GAP_RADIUS * z, 0, b > 0 ? l * y : 0, b > 0 ? l * z : 0);
      into.place(i, 0, (GAP_RADIUS + l) * y, (GAP_RADIUS + l) * z, 0, b < 0 ? -l * y : 0, b < 0 ? -l * z : 0);
    }
    out.commit(); into.commit();
  });
  return <group visible={show} userData={{ field: true }}><primitive object={out.shaft} /><primitive object={out.head} /><primitive object={into.shaft} /><primitive object={into.head} /></group>;
}
