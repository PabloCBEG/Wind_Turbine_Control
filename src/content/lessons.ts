/** Lecciones guiadas. Las condiciones se aplican al simulador; ninguna respuesta se muestra antes de probar. */
import type { Inputs, Sample } from '../engine/simulation';
import { DEG, GENERATOR, NREL, RPM, synchronousRpm } from '../model/turbine';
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
const auto = (speed: number) => ({ wind: speed, autoPitch: true, yaw: 0 });

export interface Lesson { title: string; steps: Step[] }

const wind: Lesson = {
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

const losses = (s: Sample) => s.gearboxLoss + s.generator.mechanical - s.generator.gridPower;
const generator: Lesson = {
  title: 'Del rotor a la red',
  steps: [
    {
      title: 'Cambiar par por velocidad',
      text: [
        'El rotor gira muy despacio, pero con un par enorme. Un generador compacto necesita lo contrario: mucha velocidad y poco par.',
        `La multiplicadora hace ese cambio. Sus engranajes elevan la velocidad ${NREL.gearRatio} veces. La potencia es par por velocidad, así que, salvo pérdidas, el par baja en la misma proporción.`,
      ],
      equation: {
        math: m('<msub><mi>ω</mi><mi>g</mi></msub><mo>=</mo><mi>N</mi><msub><mi>ω</mi><mi>r</mi></msub><mspace width="1.2em"/><msub><mi>Q</mi><mi>g</mi></msub><mo>≈</mo><mfrac><msub><mi>Q</mi><mi>r</mi></msub><mi>N</mi></mfrac>'),
        symbols: `ω: velocidad de giro (rad/s). Q: par (N·m). N: relación de la multiplicadora, ${NREL.gearRatio}. Subíndices: r, rotor; g, generador.`,
      },
      conditions: [{ label: '8 m/s', inputs: auto(8) }, { label: '12 m/s', inputs: auto(12) }],
      readings: (s) => [['Rotor', `${nf(s.omega / RPM, 1)} rpm`], ['Generador', `${nf(s.generatorSpeed / RPM)} rpm`], ['Par en el eje lento', `${nf(s.shaftTorque / 1e3)} kN·m`], ['Par del generador', `${nf(s.generatorTorque / 1e3, 1)} kN·m`]],
      question: {
        text: 'Divide el par del eje lento entre el del generador. ¿Por qué sale algo más de 97?',
        options: ['Porque el generador gira a otra velocidad', 'Porque la multiplicadora pierde parte del par en rozamientos', 'Porque el viento varía con la altura'], answer: 1,
        why: 'Los dientes y los rodamientos rozan. En torno a un 2,5 % de la potencia se convierte ahí en calor.',
      },
    },
    {
      title: 'Un campo que gira',
      text: [
        `El estátor está unido a la red. Sus corrientes crean un campo magnético con ${GENERATOR.poles} polos que da vueltas a una velocidad fija, la de sincronismo.`,
        'El rotor del generador puede girar más despacio o más deprisa que ese campo. A la diferencia se la llama deslizamiento. Para verlo, elige la vista Generador y ralentiza el tiempo.',
      ],
      equation: {
        math: m('<msub><mi>n</mi><mi>s</mi></msub><mo>=</mo><mfrac><mrow><mn>60</mn><mi>f</mi></mrow><mi>p</mi></mfrac><mspace width="1.2em"/><mi>s</mi><mo>=</mo><mfrac><mrow><msub><mi>n</mi><mi>s</mi></msub><mo>−</mo><mi>n</mi></mrow><msub><mi>n</mi><mi>s</mi></msub></mfrac>'),
        symbols: `nₛ: velocidad de sincronismo, ${nf(synchronousRpm)} rpm. f: frecuencia de la red, ${GENERATOR.gridFrequency} Hz. p: pares de polos, ${GENERATOR.poles / 2}. n: velocidad del generador (rpm). s: deslizamiento.`,
      },
      conditions: [{ label: '6 m/s', inputs: auto(6) }, { label: '9 m/s', inputs: auto(9) }, { label: '13 m/s', inputs: auto(13) }],
      readings: (s) => [['Generador', `${nf(s.generatorSpeed / RPM)} rpm`], ['Deslizamiento', `${nf(s.generator.slip * 100, 1)} %`], ['Frecuencia en el rotor', `${nf(s.generator.rotorFrequency, 1)} Hz`]],
      question: {
        text: 'Con 6 m/s el generador gira por debajo de 1.000 rpm. ¿Cómo entrega aun así corriente a 50 Hz?',
        options: ['La multiplicadora cambia de relación', 'El convertidor alimenta el rotor con la frecuencia que falta', 'La red baja su frecuencia'], answer: 1,
        why: 'El campo del rotor gira respecto al propio rotor. Las dos velocidades se suman y el resultado es siempre 1.000 rpm, que en el estátor son 50 Hz.',
      },
    },
    {
      title: 'Dos caminos para la potencia',
      text: [
        'Este generador se llama doblemente alimentado porque intercambia energía por el estátor y por el rotor.',
        'Por el rotor pasa solo la potencia de deslizamiento. Si el rotor va más lento que el campo, hay que alimentarlo; si va más rápido, entrega potencia.',
      ],
      equation: {
        math: m('<msub><mi>P</mi><mtext>rotor</mtext></msub><mo>≈</mo><mo>−</mo><mi>s</mi><mo>·</mo><msub><mi>P</mi><mtext>estátor</mtext></msub>'),
        symbols: 'P: potencia (W), positiva si va hacia la red. s: deslizamiento. Se desprecian las pérdidas en el cobre.',
      },
      conditions: [{ label: '6 m/s', inputs: auto(6) }, { label: '13 m/s', inputs: auto(13) }],
      readings: (s) => [['Deslizamiento', `${nf(s.generator.slip * 100, 1)} %`], ['Por el estátor', power(s.generator.statorPower)], ['Por el rotor', power(s.generator.rotorPower)], ['A la red', power(s.generator.gridPower)]],
      question: {
        text: '¿Qué ventaja tiene esto para el convertidor electrónico?',
        options: ['Puede ser pequeño, porque solo maneja una parte de la potencia', 'No hace falta convertidor', 'Trabaja siempre a potencia constante'], answer: 0,
        why: 'A potencia nominal pasan por él unos 0,7 MW de los 5. Un convertidor más pequeño cuesta menos y pierde menos.',
      },
    },
    {
      title: 'Lo que se queda por el camino',
      text: [
        'Unas pérdidas crecen con la carga: el calor en el cobre va con el cuadrado de la corriente. Otras apenas cambian: el hierro del estátor se magnetiza igual con mucho o con poco viento.',
        'El panel Energía muestra dónde se pierde cada parte.',
      ],
      equation: {
        math: m('<mi>η</mi><mo>=</mo><mfrac><msub><mi>P</mi><mtext>red</mtext></msub><mrow><msub><mi>P</mi><mtext>red</mtext></msub><mo>+</mo><msub><mi>P</mi><mtext>pérdidas</mtext></msub></mrow></mfrac>'),
        symbols: 'η: rendimiento entre el eje del rotor y la red.',
      },
      conditions: [{ label: '4 m/s', inputs: auto(4) }, { label: '12 m/s', inputs: auto(12) }],
      readings: (s) => [['A la red', power(s.electricPower)], ['Pérdidas', power(s.generator.connected ? losses(s) : 0)], ['Rendimiento', s.electricPower > 0 ? `${nf((100 * s.electricPower) / (s.electricPower + losses(s)), 1)} %` : '—']],
      question: {
        text: '¿Con qué viento aprovecha mejor la turbina lo que capta el rotor?',
        options: ['Con 4 m/s, porque hay menos pérdidas', 'Igual en los dos casos', 'Con 12 m/s, porque las pérdidas fijas pesan menos'], answer: 2,
        why: 'Con 4 m/s se pierden menos kilovatios, pero son una parte mucho mayor de lo poco que se genera.',
      },
    },
  ],
};

export const LESSONS: Lesson[] = [wind, generator];
