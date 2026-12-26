/** Primera lección guiada. Las condiciones se aplican al simulador; ninguna respuesta se muestra antes de probar. */
import type { Inputs, Sample } from '../engine/simulation';
import { DEG, NREL, RPM } from '../model/turbine';
import { nf, power } from '../ui/format';

export interface Step {
  title: string; text: string[];
  /** Ecuación en MathML, con la explicación de cada símbolo. */
  equation?: { math: string; symbols: string };
  conditions: { label: string; inputs: Partial<Inputs> }[];
  readings: (s: Sample) => [string, string][];
  question: { text: string; options: string[]; answer: number; why: string };
}

const m = (body: string) => `<math display="block">${body}</math>`;
const half = '<mfrac><mn>1</mn><mn>2</mn></mfrac>', cp = '<msub><mi>C</mi><mi>p</mi></msub>', cube = '<msup><mi>v</mi><mn>3</mn></msup>';
const auto = (wind: number) => ({ wind, autoPitch: true, yaw: 0 });

export const LESSON: { title: string; steps: Step[] } = {
  title: 'Del viento al rotor',
  steps: [
    {
      title: 'Cuánta energía trae el viento',
      text: [
        'El viento es aire en movimiento. Cada segundo cruza el círculo que barren las palas un cilindro de aire, y ese aire lleva energía.',
        'Si el viento va más rápido ocurren dos cosas a la vez: cada kilo de aire lleva más energía, que crece con el cuadrado de la velocidad, y además pasan más kilos por segundo.',
      ],
      equation: {
        math: m(`<mi>P</mi><mo>=</mo>${half}<mi>ρ</mi><mi>A</mi>${cube}`),
        symbols: `P: potencia del viento (W). ρ: densidad del aire, 1,225 kg/m³. A: área barrida, ${nf(Math.PI * NREL.tipRadius ** 2)} m². v: velocidad del viento (m/s).`,
      },
      conditions: [{ label: '5 m/s', inputs: auto(5) }, { label: '10 m/s', inputs: auto(10) }],
      readings: (s) => [['Viento', `${nf(s.wind, 1)} m/s`], ['Potencia del viento', power(s.windPower)]],
      question: {
        text: 'Al pasar de 5 a 10 m/s, ¿por cuánto se multiplica la potencia que trae el viento?',
        options: ['Por 2', 'Por 4', 'Por 8'], answer: 2,
        why: 'La velocidad está elevada al cubo: 2³ = 8. Por eso importa tanto elegir un lugar ventoso.',
      },
    },
    {
      title: 'Cuánta se puede captar',
      text: [
        'El rotor no puede quedarse con toda la energía. Para eso tendría que parar el aire, y entonces el aire parado cerraría el paso al que viene detrás.',
        'El coeficiente de potencia, Cp, es la parte que el rotor capta. Albert Betz demostró que ningún rotor de este tipo puede pasar de 16/27, un 59,3 %.',
      ],
      equation: {
        math: m(`<msub><mi>P</mi><mtext>rotor</mtext></msub><mo>=</mo>${cp}<mo>·</mo>${half}<mi>ρ</mi><mi>A</mi>${cube}<mspace width="1.2em"/>${cp}<mo>≤</mo><mfrac><mn>16</mn><mn>27</mn></mfrac>`),
        symbols: 'Cp: coeficiente de potencia, sin unidades.',
      },
      conditions: [{ label: '8 m/s', inputs: auto(8) }],
      readings: (s) => [['Potencia del viento', power(s.windPower)], ['Captada por el rotor', power(s.rotorPower)], ['Cp', s.cp === null ? '—' : nf(s.cp, 3)]],
      question: {
        text: 'Con 8 m/s, ¿qué parte de la energía del viento capta esta turbina?',
        options: ['Casi la mitad', 'El 59 %, el límite de Betz', 'Casi toda'], answer: 0,
        why: 'El Cp ronda 0,47. La diferencia con Betz se debe a la resistencia del aire sobre las palas, a las pérdidas en las puntas y a que la estela gira.',
      },
    },
    {
      title: 'A qué velocidad conviene girar',
      text: [
        'Si el rotor gira despacio, parte del aire pasa entre las palas sin aprovecharse. Si gira demasiado rápido, las palas estorban al aire y rozan más.',
        'Lo que cuenta es la velocidad específica: cuántas veces más rápido va la punta de la pala que el viento. En esta turbina el mejor valor está cerca de 7,5.',
      ],
      equation: {
        math: m('<mi>λ</mi><mo>=</mo><mfrac><mrow><mi>ω</mi><mi>R</mi></mrow><mi>v</mi></mfrac>'),
        symbols: `λ: velocidad específica o TSR. ω: velocidad de giro (rad/s). R: radio del rotor, ${NREL.tipRadius} m. v: velocidad del viento (m/s).`,
      },
      conditions: [{ label: '8 m/s', inputs: auto(8) }, { label: '10 m/s', inputs: auto(10) }],
      readings: (s) => [['Velocidad del rotor', `${nf(s.omega / RPM, 2)} rpm`], ['TSR', s.tsr === null ? '—' : nf(s.tsr, 2)], ['Cp', s.cp === null ? '—' : nf(s.cp, 3)]],
      question: {
        text: 'Pasa de 8 a 10 m/s y espera un minuto simulado. ¿Qué hace la turbina?',
        options: ['Mantiene las revoluciones y sube la TSR', 'Acelera hasta recuperar la misma TSR', 'Gira las palas para perder viento'], answer: 1,
        why: 'El control ajusta el par del generador para que el rotor acelere con el viento. La TSR vuelve a unos 7,5 y el Cp se mantiene en su máximo.',
      },
    },
    {
      title: 'Por qué se desaprovecha viento',
      text: [
        'A partir de unos 11,4 m/s el viento trae más potencia de la que admite el generador, que es de 5 MW.',
        'Entonces el control gira cada pala sobre su propio eje. Baja el ángulo con el que recibe el aire, da menos sustentación y el rotor capta solo lo necesario.',
      ],
      conditions: [{ label: '11 m/s', inputs: auto(11) }, { label: '16 m/s', inputs: auto(16) }, { label: '22 m/s', inputs: auto(22) }],
      readings: (s) => [['Paso de pala', `${nf(s.pitch / DEG, 1)}°`], ['Cp', s.cp === null ? '—' : nf(s.cp, 3)], ['Potencia entregada', power(s.electricPower)], ['Empuje', `${nf(s.thrust / 1e3)} kN`]],
      question: {
        text: 'Con 22 m/s el Cp cae por debajo de 0,1. ¿Es un fallo?',
        options: ['Sí, la turbina rinde peor de lo que debería', 'No, el control lo baja a propósito para no pasar de 5 MW', 'Sí, las palas han entrado en pérdida'], answer: 1,
        why: 'Sobra viento, así que un Cp bajo no cuesta nada. Además, al girar las palas baja el empuje que soportan la torre y el rotor.',
      },
    },
  ],
};
