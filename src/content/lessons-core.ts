/** Lecciones sobre la cadena de conversión y su control. Las condiciones se aplican al simulador; ninguna respuesta se muestra antes de probar. */
import { NREL_TUNING } from '../engine/control';
import type { Annual, Site } from '../engine/annual';
import type { Section } from '../engine/aero';
import type { Inputs, Sample } from '../engine/simulation';
import { DEG, GENERATOR, NREL, POWER_ELECTRONICS, RPM, synchronousRpm } from '../model/turbine';
import { nf, power } from '../ui/format';
import type { View } from '../ui/store';

/** Lo que un paso puede leer además del estado de la turbina. */
export interface Context { sections: Section[][]; annual: Annual | null }
export interface Step {
  title: string; text: string[];
  /** Ecuación en MathML, con la explicación de cada símbolo. */
  equation?: { math: string; symbols: string };
  /** Título de los botones; por defecto cambian el viento. */
  prompt?: string;
  conditions: { label: string; inputs?: Partial<Inputs>; site?: Partial<Site> }[];
  /** Vistas de la escena que ayudan a entender el paso. */
  views?: [View, string][];
  readings: (s: Sample, c: Context) => [string, string][];
  question: { text: string; options: string[]; answer: number; why: string };
}

export const m = (body: string) => `<math display="block">${body}</math>`;
export const half = '<mfrac><mn>1</mn><mn>2</mn></mfrac>', cp = '<msub><mi>C</mi><mi>p</mi></msub>', cube = '<msup><mi>v</mi><mn>3</mn></msup>';
export const auto = (speed: number) => ({ wind: speed, autoPitch: true, yaw: 0, reactive: 0, direction: 0, autoYaw: true, order: 'marcha' as const, turbulence: 0, fault: null, shear: 0.2, rotorInertia: 1, shaving: 0, ...NREL_TUNING });

export interface Lesson { id: string; title: string; steps: Step[] }

export const wind: Lesson = {
  id: 'viento', title: 'Del viento al rotor',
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
      readings: (s) => [['Paso de pala', `${nf(s.pitch / DEG, 1)}°`], ['Cp', s.cp === null ? '—' : nf(s.cp, 3)], ['Potencia generada', power(s.electricPower)], ['Empuje', `${nf(s.thrust / 1e3)} kN`]],
      question: {
        text: 'Con 22 m/s el Cp cae por debajo de 0,1. ¿Es un fallo?',
        options: ['Sí, la turbina rinde peor de lo que debería', 'No, el control lo baja a propósito para no pasar de 5 MW', 'Sí, las palas han entrado en pérdida'], answer: 1,
        why: 'Sobra viento, así que un Cp bajo no cuesta nada. Además, al girar las palas baja el empuje que soportan la torre y el rotor.',
      },
    },
  ],
};

const losses = (s: Sample) => s.gearboxLoss + s.generator.mechanical - s.generator.gridPower;
export const generator: Lesson = {
  id: 'generador', title: 'Del rotor al generador',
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
      readings: (s) => [['Deslizamiento', `${nf(s.generator.slip * 100, 1)} %`], ['Por el estátor', power(s.generator.statorPower)], ['Por el rotor', power(s.generator.rotorPower)], ['Generada', power(s.generator.gridPower)]],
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
        math: m('<mi>η</mi><mo>=</mo><mfrac><msub><mi>P</mi><mtext>gen</mtext></msub><mrow><msub><mi>P</mi><mtext>gen</mtext></msub><mo>+</mo><msub><mi>P</mi><mtext>pérdidas</mtext></msub></mrow></mfrac>'),
        symbols: 'η: rendimiento entre el eje del rotor y los bornes del generador.',
      },
      conditions: [{ label: '4 m/s', inputs: auto(4) }, { label: '12 m/s', inputs: auto(12) }],
      readings: (s) => [['Generada', power(s.electricPower)], ['Pérdidas', power(s.generator.connected ? losses(s) : 0)], ['Rendimiento', s.electricPower > 0 ? `${nf((100 * s.electricPower) / (s.electricPower + losses(s)), 1)} %` : '—']],
      question: {
        text: '¿Con qué viento aprovecha mejor la turbina lo que capta el rotor?',
        options: ['Con 4 m/s, porque hay menos pérdidas', 'Igual en los dos casos', 'Con 12 m/s, porque las pérdidas fijas pesan menos'], answer: 2,
        why: 'Con 4 m/s se pierden menos kilovatios, pero son una parte mucho mayor de lo poco que se genera.',
      },
    },
  ],
};

const amps = (v: number) => `${nf(v)} A`, reactive = (q: number) => ({ ...auto(8), reactive: q });
export const grid: Lesson = {
  id: 'red', title: 'Electricidad para la red',
  steps: [
    {
      title: 'Tres ondas a la vez',
      text: [
        'La red usa tres tensiones iguales, llamadas fases, desplazadas un tercio de ciclo entre sí. Repartida así, la potencia total es constante aunque cada fase suba y baje.',
        'Abre el osciloscopio del panel Red para verlas. Los valores eficaces de las tablas equivalen a los de una corriente continua que calentara lo mismo.',
      ],
      equation: {
        math: m('<mi>S</mi><mo>=</mo><msqrt><mn>3</mn></msqrt><mi>V</mi><mi>I</mi>'),
        symbols: 'S: potencia aparente (VA). V: tensión eficaz entre fases (V). I: corriente eficaz de cada fase (A).',
      },
      conditions: [{ label: '6 m/s', inputs: auto(6) }, { label: '12 m/s', inputs: auto(12) }],
      readings: (s) => [['Tensión del estátor', `${nf(s.generator.statorVoltage)} V`], ['Corriente del estátor', amps(s.generator.statorCurrent)], ['Frecuencia del estátor', s.generator.connected ? '50 Hz' : '—'], ['Potencia por el estátor', power(s.generator.statorPower)]],
      question: {
        text: 'Al subir el viento de 6 a 12 m/s, ¿qué cambia en las ondas del estátor?',
        options: ['La frecuencia', 'La altura de la onda de corriente', 'La altura de la onda de tensión'], answer: 1,
        why: 'La red impone la tensión y la frecuencia. La potencia adicional sale en forma de más corriente.',
      },
    },
    {
      title: 'Potencia que va y viene',
      text: [
        'Si la corriente va adelantada o retrasada respecto a la tensión, parte de la energía va a la red y vuelve en cada ciclo. Es la potencia reactiva. No hace trabajo, pero la red la necesita para mantener su tensión.',
        'El convertidor del rotor la regula sin tocar la potencia activa, que es la que hace trabajo.',
      ],
      equation: {
        math: m('<msup><mi>S</mi><mn>2</mn></msup><mo>=</mo><msup><mi>P</mi><mn>2</mn></msup><mo>+</mo><msup><mi>Q</mi><mn>2</mn></msup><mspace width="1.2em"/><mtext>fp</mtext><mo>=</mo><mfrac><mrow><mo>|</mo><mi>P</mi><mo>|</mo></mrow><mi>S</mi></mfrac>'),
        symbols: 'P: potencia activa (W). Q: potencia reactiva (var), positiva si se entrega. S: potencia aparente (VA). fp: factor de potencia.',
      },
      prompt: 'Con viento de 8 m/s, pide', conditions: [{ label: '−2 Mvar', inputs: reactive(-2) }, { label: '0 Mvar', inputs: reactive(0) }, { label: '+2 Mvar', inputs: reactive(2) }],
      readings: (s) => [['Activa', power(s.generator.gridPower)], ['Reactiva', `${nf(s.generator.reactive / 1e6, 2)} Mvar`], ['Corriente del estátor', amps(s.generator.statorCurrent)], ['Corriente del rotor', amps(s.generator.rotorCurrent)]],
      question: {
        text: '¿Qué le cuesta a la turbina entregar 2 Mvar?',
        options: ['Más corriente y algo más de pérdidas', 'Más de la mitad de la potencia activa', 'Nada, porque la reactiva no hace trabajo'], answer: 0,
        why: 'La corriente reactiva calienta el cobre igual que la activa. Por eso la potencia activa baja un poco y el generador necesita margen de corriente.',
      },
    },
    {
      title: 'Un almacén entre dos convertidores',
      text: [
        'Entre el rotor, a pocos hercios, y la red, a 50 Hz, hay dos convertidores unidos por un bus de corriente continua. El del rotor fija las corrientes del generador.',
        'El condensador del bus guarda muy poca energía. El segundo convertidor mantiene su tensión: si sube, manda más potencia a la red; si baja, la toma de ella.',
      ],
      equation: {
        math: m(`<mi>E</mi><mo>=</mo>${half}<mi>C</mi><msup><mi>V</mi><mn>2</mn></msup>`),
        symbols: `E: energía del bus (J). C: capacidad, ${nf(POWER_ELECTRONICS.dcCapacitance * 1e3)} mF. V: tensión del bus, ${nf(POWER_ELECTRONICS.dcVoltage)} V en equilibrio.`,
      },
      conditions: [{ label: '6 m/s', inputs: auto(6) }, { label: '13 m/s', inputs: auto(13) }],
      readings: (s) => [['Deslizamiento', `${nf(s.generator.slip * 100, 1)} %`], ['Del rotor al bus', power(s.generator.rotorPower)], ['Del bus a la red', power(s.generator.gridSidePower)], ['Tensión del bus', `${nf(s.generator.dcVoltage)} V`]],
      question: {
        text: 'Al pasar de 6 a 13 m/s la potencia del rotor cambia de sentido. ¿Qué hace la tensión del bus?',
        options: ['Se duplica', 'Cae a cero al cambiar el sentido', 'Apenas se mueve, porque el convertidor de red compensa'], answer: 2,
        why: `El bus guarda unos ${nf((0.5 * POWER_ELECTRONICS.dcCapacitance * POWER_ELECTRONICS.dcVoltage ** 2) / 1e3)} kJ, menos de lo que pasa por él en una décima de segundo a plena carga. Sin ese control, la tensión se dispararía enseguida.`,
      },
    },
    {
      title: 'Conectarse sin golpe',
      text: [
        'Unir el generador a la red de repente provocaría una corriente enorme. Antes hay que igualar tensión, frecuencia y fase.',
        'Con el interruptor abierto, el convertidor alimenta el rotor hasta que la tensión del estátor coincide con la de la red. Entonces se cierra y el par sube poco a poco.',
      ],
      prompt: 'Para el rotor con 2 m/s, espera y arranca con', conditions: [{ label: '2 m/s', inputs: auto(2) }, { label: '6 m/s', inputs: auto(6) }],
      readings: (s) => [['Interruptor', s.generator.breaker === 'cerrado' ? 'cerrado' : 'abierto'], ['Generador', `${nf(s.generatorSpeed / RPM)} rpm`], ['Diferencia de tensión', s.generator.syncError === null ? '—' : `${nf(s.generator.syncError * 100)} %`], ['Corriente del estátor', amps(s.generator.statorCurrent)]],
      question: {
        text: '¿Cuánta corriente circula por el estátor justo al cerrar el interruptor?',
        options: ['Casi ninguna', 'La nominal', 'Varias veces la nominal'], answer: 0,
        why: 'Con la misma tensión a los dos lados no hay nada que empuje corriente. La potencia llega después, cuando el control aumenta el par.',
      },
    },
  ],
};

const error = (s: Sample) => s.heading - s.direction;
export const control: Lesson = {
  id: 'control', title: 'El control de la turbina',
  steps: [
    {
      title: 'Medir, comparar y corregir',
      text: [
        'Cuando sobra viento, el controlador mantiene el rotor en 12,1 rpm. Mide la velocidad, calcula la diferencia con la deseada, que se llama error, y gira las palas para reducirla.',
        'La corrección tiene dos partes. La proporcional responde al error de ahora. La integral suma los errores pasados, así que conserva una corrección aunque el error ya sea cero.',
      ],
      equation: {
        math: m('<mi>β</mi><mo>=</mo><mi>G</mi><mo>(</mo><mi>β</mi><mo>)</mo><mo>[</mo><msub><mi>K</mi><mi>p</mi></msub><mi>e</mi><mo>+</mo><msub><mi>K</mi><mi>i</mi></msub><mo>∫</mo><mi>e</mi><mspace width=".2em"/><mi>d</mi><mi>t</mi><mo>]</mo>'),
        symbols: 'β: paso de pala (rad). e: error de velocidad del generador (rad/s). Kp y Ki: ganancias. G: factor que baja con el paso, porque con las palas más giradas cada grado tiene más efecto.',
      },
      conditions: [{ label: '13 m/s', inputs: auto(13) }, { label: '18 m/s', inputs: auto(18) }],
      readings: (s) => [['Velocidad del rotor', `${nf(s.omega / RPM, 2)} rpm`], ['Error', `${nf(s.omega / RPM - NREL.ratedRotorSpeed, 2)} rpm`], ['Paso de pala', `${nf(s.pitch / DEG, 1)}°`]],
      question: {
        text: 'Con 18 m/s y ya estable, el error es casi cero pero las palas siguen giradas. ¿Qué las mantiene así?',
        options: ['La parte proporcional', 'La parte integral', 'El viento, que las empuja'], answer: 1,
        why: 'Con error cero la parte proporcional vale cero. La integral guarda la corrección acumulada mientras hubo error.',
      },
    },
    {
      title: 'Un mal ajuste',
      text: [
        'Más ganancia no siempre es mejor. Si la parte integral pesa demasiado, el controlador sigue corrigiendo cuando ya no hace falta, se pasa y tiene que volver.',
        'Elige un ajuste, lanza una ráfaga con el botón de abajo y sigue la velocidad en el panel Control.',
      ],
      prompt: 'Con 16 m/s, multiplica Ki por', conditions: [{ label: '1', inputs: auto(16) }, { label: '8', inputs: { ...auto(16), ki: 8 } }],
      readings: (s) => [['Velocidad del rotor', `${nf(s.omega / RPM, 2)} rpm`], ['Paso de pala', `${nf(s.pitch / DEG, 1)}°`], ['Potencia generada', power(s.electricPower)]],
      question: {
        text: 'Después de la ráfaga, ¿qué hace la velocidad con la integral multiplicada por 8?',
        options: ['Se estabiliza antes', 'No cambia nada', 'Oscila mucho más tiempo'], answer: 2,
        why: 'El sistema queda poco amortiguado. Cada oscilación mueve las palas y retuerce el eje, y la fatiga acorta la vida de la turbina.',
      },
    },
    {
      title: 'Mirar al viento',
      text: [
        'La veleta mide la dirección del viento y unos motores giran la góndola, que pesa cientos de toneladas, a 0,3° por segundo.',
        'El control promedia el error y solo mueve la góndola si pasa de 8°. Tras el cambio, espera un par de minutos simulados.',
      ],
      prompt: 'Con 8 m/s, gira el viento a', conditions: [{ label: '0°', inputs: auto(8) }, { label: '5°', inputs: { ...auto(8), direction: 5 } }, { label: '25°', inputs: { ...auto(8), direction: 25 } }],
      readings: (s) => [['Dirección del viento', `${nf(s.direction, 1)}°`], ['Góndola', `${nf(s.heading, 1)}°`], ['Error', `${nf(error(s), 1)}°`], ['Potencia generada', power(s.electricPower)]],
      question: {
        text: 'Desde 0°, con un cambio de 5° la góndola no se mueve. ¿Por qué se diseña así?',
        options: ['La veleta no mide ángulos pequeños', 'Se pierde poca potencia y se evita desgastar los motores', 'Los motores no tienen fuerza suficiente'], answer: 1,
        why: 'Un error de 5° apenas cuesta potencia. Si la góndola siguiera cada cambio del viento, motores y engranajes se gastarían enseguida.',
      },
    },
    {
      title: 'Dos maneras de parar',
      text: [
        'En una parada normal las palas giran despacio hasta ponerse de canto al viento, y el generador se descarga antes de desconectarse.',
        'En una emergencia el generador se desconecta al instante, las palas giran a 8° por segundo y además actúa el freno mecánico. Después hay que volver a arrancar a propósito.',
      ],
      prompt: 'Con 12 m/s, ordena', conditions: [{ label: 'Marcha', inputs: auto(12) }, { label: 'Parada normal', inputs: { ...auto(12), order: 'paro' } }, { label: 'Emergencia', inputs: { ...auto(12), order: 'emergencia' } }],
      readings: (s) => [['Velocidad del rotor', `${nf(s.omega / RPM, 2)} rpm`], ['Paso de pala', `${nf(s.pitch / DEG, 1)}°`], ['Par en el eje lento', `${nf(s.shaftTorque / 1e6, 2)} MN·m`], ['Freno mecánico', s.brakeTorque > 0 ? 'aplicado' : 'suelto']],
      question: {
        text: 'Tras una emergencia, ¿por qué la turbina no arranca sola?',
        options: ['Porque alguien debe comprobar antes que es seguro', 'Porque se queda sin energía', 'Porque las palas no pueden volver atrás'], answer: 0,
        why: 'La protección queda enclavada: hace falta una orden expresa. Así nadie se encuentra la máquina en marcha mientras busca la avería.',
      },
    },
  ],
};

export const operation: Lesson = {
  id: 'operacion', title: 'Operar y diagnosticar',
  steps: [
    {
      title: 'El viento nunca está quieto',
      text: [
        'El viento real sube y baja sin parar porque arrastra remolinos de todos los tamaños. Eso es la turbulencia. Se mide comparando cuánto varía con su valor medio.',
        'Los remolinos grandes cambian la potencia. Los que pasan cada pocos segundos sacuden palas, eje y torre, y cada sacudida gasta un poco de su vida.',
      ],
      equation: {
        math: m('<mi>σ</mi><mo>=</mo><msub><mi>I</mi><mtext>ref</mtext></msub><mo>(</mo><mn>0,75</mn><mi>v</mi><mo>+</mo><mn>5,6</mn><mo>)</mo>'),
        symbols: 'σ: desviación típica del viento (m/s). I_ref: intensidad de referencia; 0,16 en los emplazamientos más turbulentos de la norma IEC. v: viento medio (m/s).',
      },
      prompt: 'Con 18 m/s de media, turbulencia de', conditions: [{ label: '0 %', inputs: auto(18) }, { label: '16 %', inputs: { ...auto(18), turbulence: 0.16 } }],
      readings: (s) => [['Viento', `${nf(s.wind, 1)} m/s`], ['Potencia generada', power(s.electricPower)], ['Paso de pala', `${nf(s.pitch / DEG, 1)}°`], ['Vibración', `${nf(s.vibration, 2)} m/s²`]],
      question: {
        text: 'Con 18 m/s y turbulencia, la potencia apenas cambia. ¿A costa de qué?',
        options: ['De girar las palas continuamente', 'De desconectar el generador a ratos', 'De nada: la turbulencia no afecta por encima de la potencia nominal'], answer: 0,
        why: 'El control compensa cada cambio con el paso. Los accionamientos trabajan sin descanso y las cargas en palas y torre siguen variando.',
      },
    },
    {
      title: 'Avisar antes de parar',
      text: [
        'La sala de control vigila temperaturas, vibración y velocidad. Cada medida tiene dos límites: con el primero avisa y con el segundo para la turbina.',
        'Provoca la avería, pon el tiempo 20 veces más rápido y sigue la temperatura del aceite. Tardará unos minutos simulados.',
      ],
      prompt: 'Con 13 m/s, refrigeración de la multiplicadora', conditions: [{ label: 'Bien', inputs: auto(13) }, { label: 'Averiada', inputs: { ...auto(13), fault: 'multiplicadora' } }],
      readings: (s) => [['Aceite', `${nf(s.oil)} °C`], ['Pérdidas en la multiplicadora', power(s.gearboxLoss)], ['Avisos activos', nf(s.alarms.length)], ['Potencia generada', power(s.electricPower)]],
      question: {
        text: '¿Para qué sirve que el aviso llegue varios minutos antes que la parada?',
        options: ['Para actuar a tiempo, por ejemplo reduciendo carga o mandando a alguien', 'Para que el aceite se enfríe solo', 'Para nada: es un margen de error del sensor'], answer: 0,
        why: 'El calor se acumula despacio. Ese tiempo permite planificar la reparación en lugar de sufrir una parada por sorpresa.',
      },
    },
    {
      title: 'Una avería que no se ve',
      text: [
        'Una veleta torcida engaña al control: la góndola se orienta donde le dicen y la veleta indica error cero.',
        'Ninguna máquina falla, pero falta potencia. Se descubre comparando la que da con la que debería dar para ese viento. Espera unos tres minutos simulados.',
      ],
      prompt: 'Con 8 m/s, veleta', conditions: [{ label: 'Sana', inputs: auto(8) }, { label: 'Desviada', inputs: { ...auto(8), fault: 'veleta' } }],
      readings: (s) => [['Error según la veleta', `${nf(s.measuredYaw, 1)}°`], ['Error real', `${nf(error(s), 1)}°`], ['Potencia generada', power(s.electricPower)], ['Frente a la esperada', s.production === null ? '—' : `${nf(s.production * 100)} %`]],
      question: {
        text: '¿Qué dato delata la avería en una turbina real, donde no se conoce el error verdadero?',
        options: ['El error que indica la veleta', 'La temperatura del generador', 'La producción, menor que la esperada para ese viento'], answer: 2,
        why: 'La veleta dice que todo va bien. La curva de potencia es una referencia independiente, y por eso se vigila en todos los parques.',
      },
    },
    {
      title: 'Cuando desaparece la red',
      text: [
        'El generador frena el rotor porque entrega energía a la red. Si la red desaparece, ese freno desaparece con ella y el viento sigue empujando.',
        'La protección gira las palas a bandera a toda velocidad. Hasta que lo consigue, el rotor se acelera.',
      ],
      equation: {
        math: m('<mi>J</mi><mfrac><mrow><mi>d</mi><mi>ω</mi></mrow><mrow><mi>d</mi><mi>t</mi></mrow></mfrac><mo>=</mo><msub><mi>Q</mi><mtext>viento</mtext></msub><mo>−</mo><msub><mi>Q</mi><mtext>generador</mtext></msub>'),
        symbols: 'J: inercia de rotor y generador (kg·m²). ω: velocidad de giro (rad/s). Q: par (N·m).',
      },
      prompt: 'Con 14 m/s, red', conditions: [{ label: 'Conectada', inputs: auto(14) }, { label: 'Perdida', inputs: { ...auto(14), fault: 'red' } }],
      readings: (s) => [['Velocidad del rotor', `${nf(s.omega / RPM, 2)} rpm`], ['Par del viento', `${nf(s.torque / 1e6, 2)} MN·m`], ['Par del generador', `${nf(s.generatorTorque / 1e3, 1)} kN·m`], ['Paso de pala', `${nf(s.pitch / DEG, 1)}°`]],
      question: {
        text: 'Justo después de perder la red, ¿qué hace la velocidad del rotor?',
        options: ['Baja enseguida', 'Sube unos instantes y luego baja', 'Se mantiene'], answer: 1,
        why: 'Al principio el par del viento no tiene oposición. En pocos segundos las palas giran lo suficiente para que ese par cambie de signo.',
      },
    },
  ],
};
