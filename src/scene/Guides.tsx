import { useEffect, useMemo } from 'react';
import { Line } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { DEG, NREL, hubHeight } from '../model/turbine';
import { useLab } from '../ui/lab';
import { useStore } from '../ui/store';
import type { Vec3 } from './Part';

const INK = '#34505c';
/** Rótulo de tamaño constante en pantalla, dibujado como textura. */
export function Label({ position, text }: { position: Vec3; text: string }) {
  const height = useThree((s) => s.size.height), fov = useThree((s) => (s.camera as THREE.PerspectiveCamera).fov);
  const { map, aspect } = useMemo(() => {
    const c = document.createElement('canvas'), g = c.getContext('2d')!, font = "500 40px 'IBM Plex Sans', sans-serif";
    g.font = font; c.width = Math.ceil(g.measureText(text).width) + 40; c.height = 64;
    g.font = font; g.fillStyle = 'rgba(251,252,252,.9)'; g.beginPath(); g.roundRect(0, 0, c.width, c.height, 12); g.fill();
    g.fillStyle = '#223a45'; g.textBaseline = 'middle'; g.fillText(text, 20, 34);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return { map: t, aspect: c.width / c.height };
  }, [text]);
  useEffect(() => () => map.dispose(), [map]);
  const h = ((22 / height) * 2 * Math.tan((fov * DEG) / 2));
  return (
    <sprite position={position} scale={[h * aspect, h, 1]} renderOrder={20} raycast={() => null}>
      <spriteMaterial map={map} sizeAttenuation={false} depthTest={false} transparent toneMapped={false} />
    </sprite>
  );
}
function Dimension({ a, b, text }: { a: Vec3; b: Vec3; text: string }) {
  const mid: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const vertical = Math.abs(a[1] - b[1]) > 1;
  const tick = (p: Vec3): Vec3[] => (vertical ? [[p[0], p[1], p[2] - 1.6], [p[0], p[1], p[2] + 1.6]] : [[p[0], p[1] - 1.6, p[2]], [p[0], p[1] + 1.6, p[2]]]);
  return (
    <>
      <Line raycast={() => null} points={[a, b]} color={INK} lineWidth={1.2} /><Line raycast={() => null} points={tick(a)} color={INK} lineWidth={1.2} /><Line raycast={() => null} points={tick(b)} color={INK} lineWidth={1.2} />
      <Label position={mid} text={text} />
    </>
  );
}

/** Ejes y cotas del modo ingeniería. Solo tienen sentido con la turbina montada. */
export function Guides() {
  const show = useStore((s) => s.guides && s.explode < 0.02);
  const yaw = useLab((s) => s.frame?.sample.heading ?? 0), view = useStore((s) => s.view.name);
  if (!show) return null;
  const R = NREL.tipRadius * Math.cos(NREL.precone * DEG);
  const far = view === 'conjunto' || view === 'rotor';
  return (
    <group rotation={[0, -yaw * DEG, 0]}>
      <Line raycast={() => null} points={[[0, NREL.towerHeight - 1, 0], [0, NREL.towerHeight + 9, 0]]} color="#2c8574" lineWidth={1.5} dashed dashSize={0.5} gapSize={0.25} />
      {!far && <Label position={[0, NREL.towerHeight + 9.6, 0]} text="Eje de orientación" />}
      <group position={[0, NREL.towerHeight + NREL.towerToShaft, 0]} rotation={[0, 0, -NREL.shaftTilt * DEG]}>
        <Line raycast={() => null} points={[[-12, 0, 0], [13, 0, 0]]} color="#a86c12" lineWidth={1.5} dashed dashSize={0.5} gapSize={0.25} />
        {!far && <Label position={[13.6, 0, 0]} text={`Eje del rotor, inclinado ${NREL.shaftTilt}°`} />}
      </group>
      {far && (
        <>
          <Dimension a={[-14, 0, -8]} b={[-14, hubHeight, -8]} text={`Buje a ${hubHeight.toLocaleString('es-ES', { maximumFractionDigits: 1 })} m`} />
          <Dimension a={[-12, hubHeight + R + 6, -R]} b={[-12, hubHeight + R + 6, R]} text={`Diámetro ${2 * NREL.tipRadius} m`} />
        </>
      )}
    </group>
  );
}
