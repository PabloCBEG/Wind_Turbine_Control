import { useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { drivetrainAngles, meshExternal } from '../engine/kinematics';
import { DEG, GEARBOX, NREL, highSpeedOffset, towerSections } from '../model/turbine';
import { live, sinceFrame } from '../ui/lab';
import { useStore } from '../ui/store';
import { BladeForces, FieldWave, WindProfile } from './Vectors';
import { bladeGeometry } from './geometry/blade';
import { polar } from './geometry/gears';
import * as M from './geometry/machinery';
import { hubGeometry, merge, nacelleCover, towerGeometry } from './geometry/solids';
import { cutPlane } from './materials';
import { Exploded, ExplodeProvider, Piece, useGeometry, type Vec3 } from './Part';

type Ref = RefObject<THREE.Group | null>;
const { X } = M;
const THIRDS = [0, 1, 2].map((i) => (i * 2 * Math.PI) / 3);

/** Posición calculada por el motor. Entre dos estados se avanza con la velocidad calculada, sin añadir movimiento propio. */
export const motion = { azimuth: 0, pitches: [0, 0, 0], twist: 0, flap: [0, 0, 0] };

/** Flexión de cada pala, a escala real: desplazamiento de la punta en los ejes de la propia pala, que giran con el paso. */
const BENDS = THIRDS.map((_, i) => () => { const y = motion.flap[i], p = motion.pitches[i]; return [y * Math.cos(p), y * Math.sin(p)] as const; });

function Rotor() {
  const turning = useRef<(THREE.Group | null)[]>([]);
  useFrame(() => { turning.current.forEach((g, i) => { if (g) g.rotation.y = -motion.pitches[i >> 1]; }); }); // rodamiento y pala, por parejas
  const blade = useGeometry(bladeGeometry), hub = useGeometry(hubGeometry), bearing = useGeometry(M.pitchBearing);
  const drive = useGeometry(M.pitchDrive), cone = useGeometry(M.spinner);
  return (
    <>
      <Piece part="buje" geometry={hub} finish="fundicion" />
      <Exploded by={[-5, 0, 0]}><Piece part="cono" geometry={cone} finish="pintura" /></Exploded>
      {THIRDS.map((a, i) => (
        // Eje de pala: girado en azimut, inclinado a barlovento por la conicidad y rotado por el paso.
        <group key={a} rotation={[a, 0, 0]}>
          <group rotation={[0, 0, NREL.precone * DEG]}>
            <Piece part="motores-paso" geometry={drive} finish="armario" position={[0.75, 0, 0.95]} />
            <BladeForces blade={i} />
            <Exploded by={[0, 1.6, 0]}>
              <group ref={(g) => { turning.current[2 * i] = g; }}><Piece part="rodamientos-paso" geometry={bearing} finish="acero" /></group>
            </Exploded>
            <Exploded by={[0, 4.5, 0]}>
              <group ref={(g) => { turning.current[2 * i + 1] = g; }}><Piece part="palas" geometry={blade} finish="pintura" bend={BENDS[i]} /></group>
            </Exploded>
          </group>
        </group>
      ))}
    </>
  );
}

interface StageRefs { carrier: Ref; sun: Ref; planets: RefObject<(THREE.Group | null)[]> }

function PlanetaryStage({ part, stage, refs, inputFrom, inputRadius, sunShaft }: {
  part: string; stage: typeof GEARBOX.stage1 | typeof GEARBOX.stage2; refs: StageRefs; inputFrom: number; inputRadius: number; sunShaft: number;
}) {
  const ring = useGeometry(() => M.ringGear(stage)), sun = useGeometry(() => M.sunGear(stage, sunShaft));
  const planet = useGeometry(() => M.planetGear(stage)), carrier = useGeometry(() => M.carrier(stage, inputFrom, inputRadius));
  return (
    <>
      <Piece part={part} geometry={ring} finish="acero" />
      <group ref={refs.carrier}><Piece part={part} geometry={carrier} finish="fundicion" /></group>
      <group ref={refs.sun}><Piece part={part} geometry={sun} finish="acero" /></group>
      {Array.from({ length: stage.planets }, (_, i) => (
        <group key={i} ref={(g) => { refs.planets.current[i] = g; }}><Piece part={part} geometry={planet} finish="acero" /></group>
      ))}
    </>
  );
}

function useStageRefs(): StageRefs {
  return { carrier: useRef(null), sun: useRef(null), planets: useRef([]) };
}

function Drivetrain({ rotor, s1, s2, wheel, fast }: { rotor: Ref; s1: StageRefs; s2: StageRefs; wheel: Ref; fast: RefObject<(THREE.Group | null)[]> }) {
  const g = {
    shaft: useGeometry(M.mainShaft), bearings: useGeometry(M.mainBearings), gearCase: useGeometry(M.gearboxCase),
    bull: useGeometry(M.bullGear), pinion: useGeometry(M.pinionGear), disc: useGeometry(M.brakeDisc), caliper: useGeometry(M.brakeCaliper),
    coupling: useGeometry(M.coupling), genCase: useGeometry(M.generatorCase), stator: useGeometry(M.statorCore), statorW: useGeometry(M.statorWinding),
    rotor: useGeometry(M.rotorCore), rotorW: useGeometry(M.rotorWinding), rings: useGeometry(M.slipRings), brushes: useGeometry(M.brushes),
  };
  const h = highSpeedOffset;
  const spin = (i: number) => (el: THREE.Group | null) => { fast.current[i] = el; };
  return (
    <>
      <Exploded by={[-3.2, 0, 0]}><group ref={rotor}><Piece part="eje-lento" geometry={g.shaft} finish="acero" /></group></Exploded>
      <Exploded by={[-1.6, 0, 0]}><Piece part="rodamientos-principales" geometry={g.bearings} finish="fundicion" /></Exploded>

      <Exploded by={[1.2, 3.6, 0]}><Piece part="multiplicadora" geometry={g.gearCase} finish="fundicion" /></Exploded>
      <Exploded by={[0, 0, 0]} position={[X.stage1, 0, 0]}>
        <PlanetaryStage part="etapa-1" stage={GEARBOX.stage1} refs={s1} inputFrom={1.45 - X.stage1} inputRadius={0.42} sunShaft={0.52} />
      </Exploded>
      <Exploded by={[1.5, 0, 0]} position={[X.stage2, 0, 0]}>
        <PlanetaryStage part="etapa-2" stage={GEARBOX.stage2} refs={s2} inputFrom={-0.4} inputRadius={0.17} sunShaft={X.stage3 - X.stage2 + 0.2} />
      </Exploded>
      <Exploded by={[3, 0, 0]} position={[X.stage3, 0, 0]}>
        <group ref={wheel}><Piece part="etapa-3" geometry={g.bull} finish="acero" /></group>
        <group position={[0, h, 0]} ref={spin(0)}><Piece part="etapa-3" geometry={g.pinion} finish="acero" /></group>
      </Exploded>

      <Exploded by={[4.2, 0, 0]} position={[X.brake, h, 0]}>
        <group ref={spin(1)}><Piece part="freno" geometry={g.disc} finish="acero" /></group>
        <Piece part="freno" geometry={g.caliper} finish="armario" />
      </Exploded>
      <Exploded by={[5.2, 0, 0]} position={[X.coupling, h, 0]}>
        <group ref={spin(2)}><Piece part="eje-rapido" geometry={g.coupling} finish="acero" /></group>
      </Exploded>

      <Exploded by={[7, 2.4, 0]} position={[X.generator, h, 0]}><Piece part="generador-carcasa" geometry={g.genCase} finish="fundicion" /></Exploded>
      <Exploded by={[7, 0, 0]} position={[X.generator, h, 0]}>
        <Piece part="estator" geometry={g.stator} finish="chapa" /><Piece part="estator" geometry={g.statorW} finish="cobre" />
      </Exploded>
      <group position={[X.generator - 1.2, h, 0]}><FieldWave /></group>
      <Exploded by={[10.2, 0, 0]} position={[X.generator, h, 0]}>
        <group ref={spin(3)}><Piece part="rotor-generador" geometry={g.rotor} finish="chapa" /><Piece part="rotor-generador" geometry={g.rotorW} finish="cobre" /></group>
      </Exploded>
      <Exploded by={[11.6, 0, 0]} position={[X.slipRings, h, 0]}>
        <group ref={spin(4)}><Piece part="anillos" geometry={g.rings} finish="cobre" /></group>
        <Piece part="anillos" geometry={g.brushes} finish="goma" />
      </Exploded>
    </>
  );
}

const YAW_DRIVES = [0.6, 2.5, 3.8, 5.7];

function Nacelle({ yawPinions }: { yawPinions: RefObject<(THREE.Group | null)[]> }) {
  const g = {
    cover: useGeometry(nacelleCover), bed: useGeometry(M.bedplate), cooler: useGeometry(M.cooler), cabinet: useGeometry(M.controlCabinet),
    mast: useGeometry(M.mast), cups: useGeometry(M.cups), vane: useGeometry(M.vane), bearing: useGeometry(M.yawBearing),
    motor: useGeometry(M.yawMotor), pinion: useGeometry(M.yawPinion),
  };
  return (
    <>
      <Exploded by={[0, 7, 0]}><Piece part="cubierta" geometry={g.cover} finish="pintura" /></Exploded>
      <Exploded by={[0, 8.6, 0]}>
        <Piece part="refrigeracion" geometry={g.cooler} finish="aluminio" position={[8.9, 4.9, 0]} />
        <Piece part="sensores" geometry={g.mast} finish="acero" position={[9.9, 4.8, 0]} />
        <Piece part="sensores" geometry={g.cups} finish="goma" position={[9.9, 5.95, 0.42]} />
        <Piece part="sensores" geometry={g.vane} finish="goma" position={[9.9, 5.95, -0.42]} />
      </Exploded>
      <Exploded by={[0, -0.9, 0]}><Piece part="bancada" geometry={g.bed} finish="fundicion" /></Exploded>
      <Exploded by={[0, 0, -3.5]}><Piece part="armario-control" geometry={g.cabinet} finish="armario" position={[4.6, 1.9, -1.9]} /></Exploded>
      <Exploded by={[0, -2, 0]}><Piece part="corona-orientacion" geometry={g.bearing} finish="acero" /></Exploded>
      <Exploded by={[0, -1.6, 0]}>
        {YAW_DRIVES.map((a, i) => {
          const p: Vec3 = [M.yawPinionRadius * Math.cos(a), 0, M.yawPinionRadius * Math.sin(a)];
          return (
            <group key={a} position={p}>
              <Piece part="motores-orientacion" geometry={g.motor} finish="armario" />
              <group ref={(el) => { yawPinions.current[i] = el; }}><Piece part="motores-orientacion" geometry={g.pinion} finish="acero" /></group>
            </group>
          );
        })}
      </Exploded>
    </>
  );
}

function Tower() {
  const g = {
    sections: useGeometry(() => merge([0, 1, 2].map((i) => towerGeometry(i / 3, (i + 1) / 3)))),
    flanges: useGeometry(() => merge([1, 2].map((i) => { // bridas entre tramos
      const u = (i / 3) * 10, k = Math.floor(u), t = u - k;
      const r = towerSections[k].outerRadius * (1 - t) + towerSections[k + 1].outerRadius * t;
      return M.towerFlanges((i / 3) * NREL.towerHeight, r);
    }))),
    details: useGeometry(M.towerDetails), base: useGeometry(M.foundation), conv: useGeometry(M.converter),
    trafo: useGeometry(M.transformer), coils: useGeometry(M.transformerCoils), ring: useGeometry(M.yawRing),
    cables: useGeometry(() => merge([-0.16, 0, 0.16].map((z) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.2, 1.3, z * 2), new THREE.Vector3(1.9, 6, z), new THREE.Vector3(1.4, 30, z), new THREE.Vector3(1.0, 60, z),
      new THREE.Vector3(0.6, 82, z), new THREE.Vector3(0.3, 87.9, z),
    ]), 120, 0.05, 10)))),
  };
  return (
    <>
      <Piece part="torre" geometry={g.sections} finish="pintura" />
      <Piece part="torre" geometry={g.flanges} finish="acero" />
      <Piece part="torre" geometry={g.details} finish="acero" />
      <Exploded by={[0, 0, 0]} position={[0, NREL.towerHeight, 0]}><Piece part="corona-orientacion" geometry={g.ring} finish="acero" /></Exploded>
      <Piece part="cables" geometry={g.cables} finish="goma" />
      <Exploded by={[0, 0, 7]}><Piece part="convertidor" geometry={g.conv} finish="armario" position={[0, 1.15, 1.35]} /></Exploded>
      <Exploded by={[0, 0, -7]}>
        <Piece part="transformador" geometry={g.trafo} finish="fundicion" position={[0, 1.0, -1.3]} />
        <Piece part="transformador" geometry={g.coils} finish="cobre" position={[0, 1.0, -1.3]} />
      </Exploded>
      <Exploded by={[0, -4, 0]}><Piece part="cimentacion" geometry={g.base} finish="hormigon" /></Exploded>
    </>
  );
}

export function Turbine() {
  const yaw = useRef<THREE.Group>(null), rotor = useRef<THREE.Group>(null), shaft = useRef<THREE.Group>(null), wheel = useRef<THREE.Group>(null);
  const s1 = useStageRefs(), s2 = useStageRefs(), fast = useRef<(THREE.Group | null)[]>([]), yawPinions = useRef<(THREE.Group | null)[]>([]);
  const explode = useStore((s) => s.explode);
  const normal = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const yawAngle = -(live.frame?.sample.heading ?? 0) * DEG;
    if (live.frame) {
      const { sample } = live.frame;
      motion.azimuth = sample.azimuth + sample.omega * sinceFrame();
      motion.pitches = sample.pitches; motion.twist = sample.twist; motion.flap = sample.flap;
    }
    const a = drivetrainAngles(motion.azimuth - motion.twist);
    rotor.current!.rotation.x = shaft.current!.rotation.x = motion.azimuth;
    const stage = (r: StageRefs, v: typeof a.stage1, g: typeof GEARBOX.stage1 | typeof GEARBOX.stage2) => {
      r.carrier.current!.rotation.x = v.carrier;
      r.sun.current!.rotation.x = v.sun;
      v.planets.forEach((p, i) => {
        const el = r.planets.current[i]; if (!el) return;
        const [y, z] = polar(M.carrierRadius(g), v.carrier + (2 * Math.PI * i) / g.planets);
        el.position.set(0, y, z); el.rotation.x = p;
      });
    };
    stage(s1, a.stage1, GEARBOX.stage1); stage(s2, a.stage2, GEARBOX.stage2);
    wheel.current!.rotation.x = a.wheel;
    fast.current.forEach((g) => { if (g) g.rotation.x = a.pinion; });
    yaw.current!.rotation.y = yawAngle;
    yawPinions.current.forEach((g, i) => { // la corona es fija: vista desde la góndola gira al revés
      if (g) g.rotation.y = meshExternal(-yawAngle, M.YAW.teeth, M.YAW.pinion, Math.atan2(-Math.cos(YAW_DRIVES[i]), -Math.sin(YAW_DRIVES[i])));
    });
    // El corte pasa por el eje del rotor y acompaña a la góndola.
    cutPlane.normal.copy(normal.set(-Math.sin(yawAngle), 0, -Math.cos(yawAngle))); cutPlane.constant = 0;
  });

  return (
    <ExplodeProvider value={explode}>
      <WindProfile />
      <Tower />
      <group position={[0, NREL.towerHeight, 0]}>
        <Exploded by={[0, 5, 0]}>
          <group ref={yaw}>
            <Nacelle yawPinions={yawPinions} />
            <group position={[0, NREL.towerToShaft, 0]} rotation={[0, 0, -NREL.shaftTilt * DEG]}>
              <Drivetrain rotor={shaft} s1={s1} s2={s2} wheel={wheel} fast={fast} />
              <Exploded by={[-6, 0, 0]} position={[-NREL.overhang, 0, 0]}><group ref={rotor}><Rotor /></group></Exploded>
            </group>
          </group>
        </Exploded>
      </group>
    </ExplodeProvider>
  );
}
