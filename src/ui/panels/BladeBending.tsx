import { beamRadius, bendBlade, loadAlong } from '../../engine/structure';
import { nf } from '../format';
import { useLab } from '../lab';
import { BLUE, Plot } from '../Plot';

export function BladeBending() {
  const frame = useLab((s) => s.frame);
  if (!frame) return <p>Arrancando el cálculo…</p>;
  const { sample: s, sections } = frame, beam = bendBlade(loadAlong(sections[0], s.flapAcceleration), s.omega, s.pitches[0]);
  const common = { x: beamRadius, xRange: [0, 63] as [number, number], xUnit: 'm', height: 120 };
  return (
    <>
      <p>Cuánto se aparta la primera pala de su forma recta, a favor del viento. Ahora la punta se desplaza <b data-testid="punta">{nf(s.tipDeflection, 1)} m</b>.</p>
      <Plot {...common} title="Desplazamiento" unit="m" digits={2} rest={`punta: ${nf(s.tipDeflection, 2)} m`} yRange={[Math.min(0, ...beam.deflection), Math.max(8, ...beam.deflection)]} series={[{ name: 'Desplazamiento', color: BLUE, values: beam.deflection }]} />
      <Plot {...common} title="Deformación del material" unit="%" digits={3} rest={`máxima: ${nf(s.bladeStrain * 100, 2)} %`} yRange={[Math.min(0, ...beam.strain) * 100, Math.max(0.4, ...beam.strain.map((v) => v * 100))]} series={[{ name: 'Deformación', color: BLUE, values: beam.strain.map((v) => v * 100) }]} />
      <p className="help">Eje horizontal: distancia al eje del rotor, m. Incluye la vibración de la pala en su primer modo, pero no su peso. En la escena la pala se dobla a escala real.</p>
    </>
  );
}
