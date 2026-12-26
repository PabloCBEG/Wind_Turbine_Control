import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { live, useLab } from '../ui/lab';
import { useStore } from '../ui/store';
import { CAMERA, CameraRig } from './CameraRig';
import { Guides } from './Guides';
import { Surroundings } from './Surroundings';
import { motion, Turbine } from './Turbine';

export function Scene() {
  return (
    <Canvas shadows={{ type: THREE.PCFShadowMap }} camera={CAMERA} dpr={[1, 2]} gl={{ antialias: true, logarithmicDepthBuffer: true }}
      onCreated={({ gl, scene, camera }) => {
        gl.localClippingEnabled = true; gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 0.95;
        // Punto de inspección para las pruebas en navegador.
        Object.assign(window, { __lab: { scene, camera, gl, store: useStore, lab: useLab, live, motion } });
      }}
      onPointerMissed={(e) => { if (e.type === 'click') useStore.getState().select(null); }}>
      <Surroundings />
      <Turbine />
      <Guides />
      <CameraRig />
    </Canvas>
  );
}
