import type { Sample, Status, Trip } from '../engine/simulation';
import { startTurbine, useLab } from './lab';

const STATUS: Record<Exclude<Status, 'parada'>, [string, string]> = {
  'sin-produccion': ['Sin producción', 'El rotor gira demasiado despacio para conectar el generador.'],
  arrancando: ['Arrancando', 'El viento acelera el rotor. El generador se conecta al llegar a 6,9 rpm.'],
  conectando: ['Conectando', 'El generador iguala su tensión a la de la red antes de cerrar el interruptor.'],
  parcial: ['Carga parcial', 'El par del generador se ajusta para aprovechar el máximo viento posible.'],
  nominal: ['Potencia nominal', 'Sobra viento: las palas giran sobre su eje para no pasar de 5 MW.'],
  parando: ['Parada normal en curso', 'Las palas van a bandera a 2° por segundo y el generador se descarga antes de desconectarse.'],
  parado: ['Parada', 'Palas en bandera y generador desconectado. Lista para arrancar.'],
};
const TRIP: Record<Trip, string> = {
  sobrevelocidad: 'El rotor superó 14,5 rpm.',
  viento: 'El viento medio superó 25 m/s.',
  orientacion: 'La góndola se desvió más de 45° del viento.',
  emergencia: 'Se pulsó la parada de emergencia. El freno mecánico sigue puesto hasta volver a arrancar.',
};
/** Por qué está desconectado el generador. */
export const idleReason = (s: Sample) => (s.trip ? `Parada de protección. ${TRIP[s.trip]}` : s.status === 'parada' ? '' : STATUS[s.status][1]);

export function StatusCard() {
  const frame = useLab((l) => l.frame);
  if (!frame) return null;
  const s = frame.sample, [name, help] = s.status === 'parada' ? ['Parada de protección', `${s.trip ? TRIP[s.trip] : ''} Las palas van a bandera y el generador se desconecta.`] : STATUS[s.status];
  return (
    <div className={`status ${s.status}`} data-testid="estado">
      <b>{name}</b><p>{help}</p>
      {s.trip && <button className="toggle" disabled={!frame.canRearm} onClick={startTurbine}>{frame.canRearm ? 'Volver a arrancar'
        : s.trip === 'orientacion' ? 'Esperando a que la góndola se oriente' : s.trip === 'viento' ? 'Esperando a que baje el viento y pare el rotor' : 'Esperando a que pare el rotor'}</button>}
    </div>
  );
}
