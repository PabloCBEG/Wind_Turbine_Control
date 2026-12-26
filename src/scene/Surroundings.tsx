import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { useStore } from '../ui/store';

/** Reflejos de estudio generados en local, sin descargar imágenes. */
export function Reflections() {
  const { gl, scene } = useThree();
  const mode = useStore((s) => s.mode);
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl), room = new RoomEnvironment(), rt = pmrem.fromScene(room, 0.04);
    scene.environment = rt.texture;
    return () => { scene.environment = null; rt.dispose(); pmrem.dispose(); };
  }, [gl, scene]);
  useEffect(() => { scene.environmentIntensity = mode === 'presentacion' ? 0.4 : 0.5; }, [scene, mode]);
  return null;
}

const hash = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x: number, z: number) {
  const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(hash(i, j), hash(i + 1, j), u), THREE.MathUtils.lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}
const fbm = (x: number, z: number) => noise(x, z) * 0.55 + noise(x * 2.1, z * 2.1) * 0.28 + noise(x * 4.3, z * 4.3) * 0.17;

/** Altura del terreno: llano junto a la torre, colinas suaves a lo lejos. */
function terrainHeight(x: number, z: number) {
  const d = Math.hypot(x, z), k = THREE.MathUtils.smoothstep(d, 60, 900);
  return k * (fbm(x / 420 + 7, z / 420 + 3) - 0.42) * 190 - 0.05;
}

const SUN = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(62), THREE.MathUtils.degToRad(-128));

function Landscape() {
  const sky = useMemo(() => {
    const s = new Sky(); s.scale.setScalar(9000);
    const u = s.material.uniforms;
    u.rayleigh.value = 1.1; u.mieCoefficient.value = 0.006; u.mieDirectionalG.value = 0.8; u.sunPosition.value.copy(SUN);
    return s;
  }, []);
  const ground = useMemo(() => {
    const g = new THREE.PlaneGeometry(6400, 6400, 200, 200); g.rotateX(-Math.PI / 2);
    const p = g.getAttribute('position');
    // Más densidad de malla cerca de la torre.
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / 3200, z = p.getZ(i) / 3200, w = (v: number) => Math.sign(v) * Math.abs(v) ** 1.9 * 3200;
      p.setXYZ(i, w(x), terrainHeight(w(x), w(z)), w(z));
    }
    const colors = new Float32Array(p.count * 3), c = new THREE.Color(), grass = new THREE.Color('#6d8a4a'), dry = new THREE.Color('#b3a566'), dark = new THREE.Color('#4a6a3c');
    for (let i = 0; i < p.count; i++) {
      const n = fbm(p.getX(i) / 90, p.getZ(i) / 90), m = fbm(p.getX(i) / 260 + 40, p.getZ(i) / 260);
      c.copy(dark).lerp(grass, THREE.MathUtils.smoothstep(n, 0.25, 0.6)).lerp(dry, THREE.MathUtils.smoothstep(m, 0.45, 0.7) * 0.75);
      c.toArray(colors, i * 3);
    }
    const uv = g.getAttribute('uv');
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 16, p.getZ(i) / 16);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3)); g.computeVertexNormals();
    return g;
  }, []);
  const detail = useMemo(() => {
    const n = 256, c = document.createElement('canvas'); c.width = c.height = n;
    const g = c.getContext('2d')!, img = g.createImageData(n, n);
    for (let i = 0; i < n * n; i++) {
      const v = 175 + 80 * hash(i % n, Math.floor(i / n)) ** 0.7; // hierba: grano fino que se repite cada 16 m
      img.data.set([v, v, v, 255], i * 4);
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const trees = useMemo(() => {
    const ball = new THREE.IcosahedronGeometry(1, 2);
    ball.deleteAttribute('uv'); ball.deleteAttribute('normal');
    const crown = mergeVertices(ball), p = crown.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const k = 0.82 + 0.34 * hash(Math.round(p.getX(i) * 9), Math.round(p.getY(i) * 9 + p.getZ(i) * 5));
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 1.15, p.getZ(i) * k);
    }
    crown.computeVertexNormals();
    const count = 1500, m = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.3 }), count);
    const o = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0, k = 0; i < count; k++) {
      const a = hash(k, 1) * Math.PI * 2, d = 130 + 1500 * hash(k, 2) ** 1.3, x = d * Math.cos(a), z = d * Math.sin(a);
      if (fbm(x / 130 + 90, z / 130) < 0.53) continue; // crecen en manchas
      const s = 3 + 3.5 * hash(k, 3);
      o.position.set(x, terrainHeight(x, z) + s * 0.75, z); o.scale.setScalar(s); o.rotation.y = a * 7; o.updateMatrix();
      m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set('#3f5f33').lerp(new THREE.Color('#6b7d3c'), hash(k, 4))); i++;
    }
    m.frustumCulled = false; m.raycast = () => {};
    return m;
  }, []);
  return (
    <>
      <primitive object={sky} />
      <primitive object={trees} />
      <fog attach="fog" args={['#c3d3dc', 500, 3600]} />
      <mesh geometry={ground} receiveShadow raycast={() => null}><meshStandardMaterial vertexColors map={detail} roughness={1} envMapIntensity={0.35} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-6, 0.0, 0]} receiveShadow raycast={() => null}>
        <circleGeometry args={[19, 64]} /><meshStandardMaterial color="#a9a08c" roughness={1} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
      </mesh>
    </>
  );
}

export function Surroundings() {
  const mode = useStore((s) => s.mode);
  const outside = mode === 'presentacion';
  return (
    <>
      <Reflections />
      {outside ? <Landscape /> : (
        <>
          <color attach="background" args={['#e4eaec']} />
          <gridHelper args={[200, 40, '#8fa3ab', '#c3d0d4']} position={[0, 0.01, 0]} raycast={() => null} />
        </>
      )}
      <hemisphereLight args={[outside ? '#cfe2f2' : '#ffffff', outside ? '#7c7f5c' : '#b9c4c6', outside ? 0.5 : 0.7]} />
      <directionalLight position={outside ? SUN.clone().multiplyScalar(260).toArray() : [-90, 210, 130]} intensity={outside ? 2.8 : 2.1} color={outside ? '#fff1da' : '#ffffff'}
        castShadow={outside} shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.12}
        shadow-camera-left={-95} shadow-camera-right={95} shadow-camera-top={170} shadow-camera-bottom={-60} shadow-camera-near={1} shadow-camera-far={600} />
    </>
  );
}
