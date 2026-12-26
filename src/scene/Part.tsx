import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { PART_BY_ID } from '../content/parts';
import { useStore } from '../ui/store';
import { capMaterial, material, type Finish, type Look } from './materials';

export type Vec3 = [number, number, number];
interface PieceProps {
  part: string; geometry: THREE.BufferGeometry; finish: Finish; position?: Vec3; rotation?: Vec3;
}

/** Objeto dibujado que pertenece a un componente del catálogo: gestiona selección, visibilidad, transparencia y corte. */
export function Piece({ part, geometry, finish, position, rotation }: PieceProps) {
  const info = PART_BY_ID[part];
  const mode = useStore((s) => s.mode);
  const hidden = useStore((s) => !!s.hidden[part]);
  const selected = useStore((s) => s.selected === part);
  const hovered = useStore((s) => s.hovered === part);
  const ghosted = useStore((s) => s.isolate && s.selected !== null && s.selected !== part);
  const translucent = useStore((s) => s.translucent);
  const section = useStore((s) => s.section);
  if (hidden) return null;

  const cut = section && !!(info.shell || info.hollow) && !ghosted;
  const look: Look = ghosted ? 'ghost' : selected ? 'selected' : info.shell && translucent && !cut ? 'shell' : hovered ? 'hover' : 'normal';
  const seeThrough = look === 'ghost' || look === 'shell';
  // Una carcasa translúcida cede el clic a lo que tenga dentro; solo se selecciona si no hay nada más bajo el cursor.
  const yields = (e: ThreeEvent<MouseEvent | PointerEvent>) =>
    seeThrough && e.intersections.some((i) => i.object.userData.part && !i.object.userData.seeThrough);
  const handlers = look === 'ghost' ? { raycast: () => null } : {
    onClick: (e: ThreeEvent<MouseEvent>) => {
      if (e.delta > 4 || yields(e)) return;
      e.stopPropagation();
      useStore.getState().select(part);
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      if (yields(e)) return;
      e.stopPropagation();
      useStore.getState().set({ hovered: part });
    },
    onPointerOut: () => { if (useStore.getState().hovered === part) useStore.getState().set({ hovered: null }); },
  };
  return (
    <group position={position} rotation={rotation}>
      <mesh geometry={geometry} material={material(finish, info.system, mode, look, cut)} userData={{ part, seeThrough }}
        castShadow={!seeThrough} receiveShadow={!seeThrough} renderOrder={seeThrough ? 2 : 0} {...handlers} />
      {cut && <mesh geometry={geometry} material={capMaterial(info.system)} userData={{ part, seeThrough: true }} raycast={() => null} />}
    </group>
  );
}

const ExplodeContext = createContext(0);
export const ExplodeProvider = ExplodeContext.Provider;

/** Desplaza su contenido según el grado de despiece (0 a 1). */
export function Exploded({ by, position = [0, 0, 0], children }: { by: Vec3; position?: Vec3; children: ReactNode }) {
  const k = useContext(ExplodeContext);
  return <group position={[position[0] + by[0] * k, position[1] + by[1] * k, position[2] + by[2] * k]}>{children}</group>;
}

export function useGeometry(make: () => THREE.BufferGeometry) {
  // La geometría es constante: se construye una vez por componente.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(make, []);
}
