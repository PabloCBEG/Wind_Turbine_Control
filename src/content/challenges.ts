/** Retos: se dan por superados solo cuando la simulación cumple las condiciones. */
import type { Summary } from '../engine/experiment';
import type { Scenario } from '../engine/protocol';
import type { Inputs, Sample } from '../engine/simulation';
import { nf, power } from '../ui/format';
import { auto } from './lessons-core';

export interface Goal { label: string; value: string; ok: boolean }
interface Base { id: string; title: string; text: string[]; hint: string; done: string }
/** Se comprueba sobre la turbina de la escena, segundo a segundo. */
export interface LiveChallenge extends Base { kind: 'vivo'; start: Partial<Inputs>; hold: number; goals: (s: Sample, i: Inputs) => Goal[] }
/** Se comprueba con un ensayo aparte que usa los controladores ajustados por el usuario. */
export interface TestChallenge extends Base { kind: 'ensayo'; start: Partial<Inputs>; scenario: (i: Inputs) => Scenario; goals: (s: Summary) => Goal[] }
/** Se resuelve en la sala de control. */
export interface RoomChallenge extends Base { kind: 'sala'; count: number }
export type Challenge = LiveChallenge | TestChallenge | RoomChallenge;

const same = (v: number, wanted: number) => Math.abs(v - wanted) < 0.05;
export const CHALLENGES: Challenge[] = [
  {
    id: 'arranque', kind: 'vivo', title: 'Primer arranque', start: { ...auto(10), order: 'paro' }, hold: 20,
    text: ['La turbina está parada y el viento es de 10 m/s. Ponla en marcha y mantén más de 3 MW durante 20 segundos.'],
    hint: 'El botón Arrancar está junto a los controles del viento. El rotor tarda en ganar velocidad.',
    done: 'El rotor ha acelerado, el generador se ha sincronizado con la red y el par ha subido poco a poco.',
    goals: (s, i) => [{ label: 'Viento de 10 m/s', value: `${nf(i.wind, 1)} m/s`, ok: same(i.wind, 10) }, { label: 'Más de 3 MW', value: power(s.electricPower), ok: s.electricPower > 3e6 }],
  },
  {
    id: 'optimo', kind: 'vivo', title: 'Recuperar el punto óptimo', start: { ...auto(7), autoYaw: false, yaw: 0, direction: 20, torqueGain: 2 }, hold: 30,
    text: ['Con 7 m/s esta turbina debería captar casi la mitad de la energía del viento, pero alguien ha dejado mal dos ajustes. Encuéntralos y mantén el Cp por encima de 0,46 durante 30 segundos.'],
    hint: 'Compara la góndola con la dirección del viento y revisa las ganancias en el panel Control.',
    done: 'Un error de orientación de 20° cuesta en torno a un 15 % de potencia. La ganancia de par influye mucho menos: cerca del óptimo la curva de Cp es bastante plana.',
    goals: (s, i) => [
      { label: 'Viento de 7 m/s', value: `${nf(i.wind, 1)} m/s`, ok: same(i.wind, 7) },
      { label: 'Cp mayor que 0,46', value: s.cp === null ? '—' : nf(s.cp, 3), ok: (s.cp ?? 0) > 0.46 },
      (() => { const n = +(Math.abs(s.heading - s.direction) < 5) + +(Math.abs(i.torqueGain - 1) < 0.06); return { label: 'Ajustes corregidos', value: `${n} de 2`, ok: n === 2 }; })(),
    ],
  },
  {
    id: 'medida', kind: 'vivo', title: 'Potencia a medida', start: auto(14), hold: 30,
    text: ['La red está saturada y pide limitar la producción. Con 14 m/s de viento, entrega entre 2,4 y 2,6 MW durante 30 segundos.'],
    hint: 'Desactiva el paso automático y gira las palas a mano. Cada cambio tarda casi un minuto en asentarse.',
    done: 'Así se reduce potencia en un parque real: se deja pasar viento girando las palas. Un controlador comercial lo hace solo.',
    goals: (s, i) => [{ label: 'Viento de 14 m/s', value: `${nf(i.wind, 1)} m/s`, ok: same(i.wind, 14) }, { label: 'Entre 2,4 y 2,6 MW', value: power(s.electricPower), ok: s.electricPower >= 2.4e6 && s.electricPower <= 2.6e6 }],
  },
  {
    id: 'cargas', kind: 'vivo', title: 'Cuidar las palas', start: auto(11.5), hold: 20,
    text: ['Con 11,5 m/s las palas se doblan más que con ningún otro viento. Consigue que la punta nunca se desplace más de 5 m durante 20 segundos y sigue generando al menos 4 MW.'],
    hint: 'Unos pocos grados de paso fijo bajan el empuje mucho más que la potencia. La punta se dobla más cuando la pala pasa por arriba.',
    done: 'Se llama recorte de empuje, y en el panel Vida puedes hacer que el control lo aplique solo. Se renuncia a un poco de energía cerca del viento nominal y, a cambio, palas y torre soportan bastante menos carga.',
    goals: (s, i) => [
      { label: 'Viento de 11,5 m/s', value: `${nf(i.wind, 1)} m/s`, ok: same(i.wind, 11.5) },
      { label: 'Punta a menos de 5 m', value: `${nf(s.tipDeflection, 1)} m`, ok: s.tipDeflection <= 5 },
      { label: 'Al menos 4 MW', value: power(s.electricPower), ok: s.electricPower >= 4e6 },
    ],
  },
  {
    id: 'ajuste', kind: 'ensayo', title: 'Mejorar el control', start: auto(14),
    text: ['Ajusta el control de paso para que, cuando el viento suba de 14 a 18 m/s, la velocidad del rotor se pase como mucho un 6 % y se estabilice en menos de 9 segundos.'],
    hint: 'Más parte proporcional reduce el sobrepaso. La integral decide cuánto tarda en volver, pero en exceso lo hace oscilar.',
    done: 'Conviene ser prudente: el simulador no incluye el desgaste de los accionamientos ni los modos de vibración más rápidos, y en una turbina real esas dos cosas limitan las ganancias.',
    scenario: ({ kp, ki, kd }) => ({ name: 'Tu ajuste', start: { ...auto(14), kp, ki, kd }, change: { wind: 18 } }),
    goals: (s) => [
      { label: 'Sobrepaso del 6 % o menos', value: `${nf(s.overshoot, 1)} %`, ok: s.overshoot <= 6 && !s.tripped },
      { label: 'Estable en menos de 9 s', value: s.settling === null ? 'no se estabiliza' : `${nf(s.settling, 1)} s`, ok: s.settling !== null && s.settling < 9 },
    ],
  },
  {
    id: 'diagnostico', kind: 'sala', title: 'Tres averías', count: 3,
    text: ['Diagnostica tres averías ocultas distintas en la sala de control. Pide una con el botón Avería oculta, observa y elige la causa. Solo cuentan las que aciertes a la primera.'],
    hint: 'Las averías de temperatura tardan: acelera el tiempo. La de la pala solo aparece cuando el control necesita girarlas, y la de la veleta, en la producción.',
    done: 'Has localizado averías mirando solo las medidas, como se hace a distancia en un parque real.',
  },
];
