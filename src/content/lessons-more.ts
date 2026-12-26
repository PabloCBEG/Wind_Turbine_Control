/** Lecciones de introducción, palas, dinámica, estructura y energía anual. */
import { stationRadius } from '../engine/aero';
import type { Sample } from '../engine/simulation';
import { TOWER_FREQUENCY } from '../engine/tower';
import { DEG, NREL, RPM, WIND } from '../model/turbine';
import { nf, power } from '../ui/format';
import { auto, half, m, type Context, type Lesson } from './lessons-core';

const J = NREL.drivetrainInertia, MWH = 3.6e9;
const near = (r: number) => stationRadius.reduce((best, x, i) => (Math.abs(x - r) < Math.abs(stationRadius[best] - r) ? i : best), 0);
const ROOT = near(16), MIDDLE = near(44), TIP = near(59);
const degrees = (rad: number, d = 1) => `${nf(rad / DEG, d)}°`;
const attack = (c: Context, i: number) => degrees(c.sections[0][i].attack);
const fixed = (pitch: number) => ({ ...auto(8), autoPitch: false, pitch });
const STATE: Record<Sample['status'], string> = { parcial: 'genera, carga parcial', nominal: 'genera, plena potencia', arrancando: 'arrancando', conectando: 'conectándose', 'sin-produccion': 'no genera', parando: 'parando', parado: 'parada', parada: 'parada por protección' };

export const intro: Lesson = {
  id: 'turbina', title: 'Conocer la turbina',
  steps: [
    {
      title: 'Qué hace cada parte',
      text: [
        'Un aerogenerador convierte el empuje del viento en electricidad. El rotor, con tres palas y un buje, recoge la energía y hace girar un eje.',
        'Dentro de la góndola, la multiplicadora aumenta la velocidad de giro y el generador produce la electricidad. La torre lo sostiene todo a 90 m de altura, donde el viento es más fuerte. Recorre las piezas con estos botones o pulsa sobre ellas para abrir su ficha.',
      ],
      views: [['rotor', 'Rotor'], ['gondola', 'Góndola'], ['multiplicadora', 'Multiplicadora'], ['generador', 'Generador'], ['base', 'Base']],
      conditions: [{ label: '8 m/s', inputs: auto(8) }],
      readings: (s) => [['Velocidad del rotor', `${nf(s.omega / RPM, 1)} rpm`], ['Velocidad del generador', `${nf(s.generatorSpeed / RPM)} rpm`], ['Potencia generada', power(s.electricPower)]],
      question: {
        text: 'El generador gira mucho más rápido que el rotor. ¿Qué pieza lo hace posible?',
        options: ['El buje', 'La multiplicadora', 'El convertidor'], answer: 1,
        why: `Sus engranajes multiplican la velocidad por ${NREL.gearRatio}. El buje solo une las palas al eje y el convertidor trabaja con electricidad.`,
      },
    },
    {
      title: 'De una energía a otra',
      text: [
        'La energía cambia de forma tres veces: el viento la trae como movimiento del aire, el rotor la convierte en giro y el generador la convierte en electricidad.',
        'En cada paso una parte se pierde o se deja pasar. La potencia dice cuánta energía cruza cada segundo y se mide en vatios. Un megavatio, MW, es un millón de vatios.',
      ],
      equation: {
        math: m('<mi>P</mi><mo>=</mo><mfrac><mi>E</mi><mi>t</mi></mfrac>'),
        symbols: 'P: potencia (W). E: energía (J). t: tiempo (s). En electricidad se usa mucho el megavatio hora, MWh: la energía de 1 MW durante una hora.',
      },
      conditions: [{ label: '8 m/s', inputs: auto(8) }, { label: '10 m/s', inputs: auto(10) }],
      readings: (s) => [['En el viento', power(s.windPower)], ['En el eje del rotor', power(s.rotorPower)], ['Generada', power(s.electricPower)], ['Entregada a la red', power(s.exportPower)]],
      question: {
        text: '¿En qué paso se queda atrás más energía?',
        options: ['Del viento al rotor', 'Del rotor al generador', 'Del generador a la red'], answer: 0,
        why: 'Más de la mitad sigue con el aire que se aleja. No es un defecto: si el aire no pudiera marcharse, dejaría de llegar aire nuevo.',
      },
    },
    {
      title: 'Cuándo trabaja',
      text: [
        `Con menos de ${WIND.cutIn} m/s el viento no compensa ni los rozamientos. Desde ahí la potencia crece hasta los 5 MW, que se alcanzan cerca de ${nf(WIND.rated, 1)} m/s.`,
        `Con más viento la turbina mantiene esos 5 MW. Si la media pasa de ${WIND.cutOut} m/s, se para para protegerse. Cambia el viento y espera a que se estabilice.`,
      ],
      conditions: [{ label: '2 m/s', inputs: auto(2) }, { label: '8 m/s', inputs: auto(8) }, { label: '15 m/s', inputs: auto(15) }, { label: '27 m/s', inputs: auto(27) }],
      readings: (s) => [['Viento ahora', `${nf(s.wind, 1)} m/s`], ['Potencia generada', power(s.electricPower)], ['Estado', STATE[s.status]]],
      question: {
        text: 'Hay un temporal con 27 m/s. ¿Cuánto produce la turbina?',
        options: ['Más de 5 MW', '5 MW', 'Nada'], answer: 2,
        why: 'Se para con las palas de canto al viento. Un viento así es tan poco frecuente que no compensa reforzar toda la máquina para aprovecharlo.',
      },
    },
  ],
};

export const blades: Lesson = {
  id: 'palas', title: 'Palas que vuelan',
  steps: [
    {
      title: 'El aire que ve la pala',
      text: [
        'Una pala no solo recibe el viento: al girar, también corta el aire de lado, como la mano fuera de la ventanilla de un coche. Las dos velocidades se combinan en una sola, la velocidad relativa.',
        'El ángulo entre ese aire y la cuerda, la línea que une los dos bordes de la pala, es el ángulo de ataque. De él depende casi todo lo que hace la pala. El panel Rotor lo dibuja.',
      ],
      equation: {
        math: m('<mi>α</mi><mo>=</mo><mi>φ</mi><mo>−</mo><mo>(</mo><mi>θ</mi><mo>+</mo><mi>β</mi><mo>)</mo>'),
        symbols: 'α: ángulo de ataque. φ: ángulo del aire relativo con el plano de giro. θ: torsión, el giro con que está construida la pala en ese punto. β: paso, el giro que añade el control.',
      },
      views: [['rotor', 'Ver las fuerzas en el rotor']],
      conditions: [{ label: '6 m/s', inputs: auto(6) }, { label: '10 m/s', inputs: auto(10) }, { label: '16 m/s', inputs: auto(16) }],
      readings: (_, c) => { const s = c.sections[0][MIDDLE]; return [['Radio de la sección', `${nf(stationRadius[MIDDLE], 1)} m`], ['Velocidad relativa', `${nf(s.relative)} m/s`], ['Ángulo del aire', degrees(s.inflow)], ['Ángulo de ataque', degrees(s.attack)]]; },
      question: {
        text: 'Con 10 m/s de viento, ¿a qué velocidad llega el aire a esa sección?',
        options: ['A 10 m/s', 'A más de 40 m/s', 'A menos de 10 m/s, porque el rotor lo frena'], answer: 1,
        why: 'Domina el giro: a 44 m del eje la pala avanza a unos 50 m/s. Por eso las palas pueden ser estrechas y aun así captar mucha energía.',
      },
    },
    {
      title: 'Sustentación y resistencia',
      text: [
        'El aire empuja el perfil con dos fuerzas. La sustentación es perpendicular al aire relativo y es la que hace girar el rotor. La resistencia va en la dirección del aire y lo frena.',
        'Un buen perfil da más de cien veces más sustentación que resistencia. Al girar la pala sobre su eje baja el ángulo de ataque y, con él, la sustentación.',
      ],
      equation: {
        math: m(`<mi>L</mi><mo>=</mo>${half}<mi>ρ</mi><msup><mi>W</mi><mn>2</mn></msup><mi>c</mi><msub><mi>C</mi><mi>L</mi></msub><mspace width="1.2em"/><mi>D</mi><mo>=</mo>${half}<mi>ρ</mi><msup><mi>W</mi><mn>2</mn></msup><mi>c</mi><msub><mi>C</mi><mi>D</mi></msub>`),
        symbols: 'L y D: sustentación y resistencia por metro de pala (N/m). W: velocidad relativa (m/s). c: cuerda (m). C_L y C_D: coeficientes del perfil, que dependen del ángulo de ataque.',
      },
      prompt: 'Con 8 m/s, fija el paso en', conditions: [0, 4, 8].map((p) => ({ label: `${p}°`, inputs: fixed(p) })),
      readings: (s, c) => { const x = c.sections[0][MIDDLE]; return [['Ángulo de ataque', degrees(x.attack)], ['Sustentación, C_L', nf(x.cl, 2)], ['Resistencia, C_D', nf(x.cd, 4)], ['Potencia generada', power(s.electricPower)]]; },
      question: {
        text: 'Al pasar el paso de 0° a 8° cae la potencia. ¿Por qué?',
        options: ['Porque la resistencia se dispara', 'Porque baja la sustentación', 'Porque el viento llega con menos velocidad'], answer: 1,
        why: 'La resistencia apenas cambia. Lo que se reduce es la sustentación, y con ella el par que mueve el rotor.',
      },
    },
    {
      title: 'Por qué la pala está torcida',
      text: [
        'Cerca del buje la pala se mueve despacio y el aire llega muy de frente. En la punta se mueve muy deprisa y el aire llega casi de lado.',
        'Si la pala fuera plana, solo una zona trabajaría con un buen ángulo. Por eso se construye con torsión: unos 13° junto al buje y casi nada en la punta.',
      ],
      views: [['rotor', 'Ver el rotor'], ['buje', 'Mirar desde el buje']],
      conditions: [{ label: '6 m/s', inputs: auto(6) }, { label: '9 m/s', inputs: auto(9) }],
      readings: (_, c) => [
        [`Aire a ${nf(stationRadius[ROOT])} m del eje`, degrees(c.sections[0][ROOT].inflow)], [`Aire a ${nf(stationRadius[TIP])} m`, degrees(c.sections[0][TIP].inflow)],
        [`Ataque a ${nf(stationRadius[ROOT])} m`, attack(c, ROOT)], [`Ataque a ${nf(stationRadius[TIP])} m`, attack(c, TIP)],
      ],
      question: {
        text: 'Compara los ángulos del aire con los de ataque. ¿Qué consigue la torsión?',
        options: ['Que el aire llegue con el mismo ángulo a toda la pala', 'Que el ángulo de ataque varíe mucho menos que el del aire', 'Que la punta vaya más despacio'], answer: 1,
        why: 'El ángulo del aire cambia más de 10° entre las dos secciones y el de ataque, unos pocos. Así casi toda la pala trabaja cerca de su mejor punto.',
      },
    },
    {
      title: 'Más viento arriba que abajo',
      text: [
        'El suelo frena el aire, así que el viento crece con la altura. Una pala recibe más viento cuando pasa por arriba que cuando pasa por abajo, 120 m más cerca del suelo.',
        'Compara los dos casos y mira cómo sube y baja la flexión en la raíz. El panel Medidas lo muestra a lo largo del tiempo.',
      ],
      equation: {
        math: m('<mi>v</mi><mo>(</mo><mi>z</mi><mo>)</mo><mo>=</mo><msub><mi>v</mi><mtext>buje</mtext></msub><msup><mrow><mo>(</mo><mfrac><mi>z</mi><mi>H</mi></mfrac><mo>)</mo></mrow><mi>α</mi></msup>'),
        symbols: 'z: altura (m). H: altura del buje, 90 m. α: exponente del perfil, que aquí no es el ángulo de ataque: 0 es viento uniforme y 0,2 un terreno llano habitual.',
      },
      prompt: 'Con 8 m/s, exponente', conditions: [{ label: '0', inputs: { ...auto(8), shear: 0 } }, { label: '0,2', inputs: { ...auto(8), shear: 0.2 } }, { label: '0,4', inputs: { ...auto(8), shear: 0.4 } }],
      readings: (s) => [['Posición de la primera pala', `${nf((s.azimuth / DEG) % 360)}°`], ['Flexión en su raíz', `${nf(s.bending / 1e6, 2)} MN·m`], ['Potencia generada', power(s.electricPower)]],
      question: {
        text: 'Con 0,4 la flexión sube y baja en cada vuelta. ¿Por qué preocupa, si la potencia apenas cambia?',
        options: ['Porque son millones de ciclos y cada uno fatiga el material', 'Porque la turbina deja de estar equilibrada y se cae', 'Porque el generador pierde el sincronismo'], answer: 0,
        why: 'A unas 10 vueltas por minuto son unos cinco millones de ciclos al año. Muchas cargas moderadas pueden romper una pieza que aguantaría una sola mucho mayor.',
      },
    },
  ],
};

export const dynamics: Lesson = {
  id: 'dinamica', title: 'Girar y acelerar',
  steps: [
    {
      title: 'La diferencia de pares',
      text: [
        'El viento aplica un par al rotor, una fuerza que lo hace girar. El generador aplica otro en contra. Si son iguales, la velocidad no cambia; si gana uno, el rotor acelera o frena.',
        'Es la segunda ley de Newton para el giro. Pasa de 8 a 10 m/s y compara los dos pares durante el cambio.',
      ],
      equation: {
        math: m('<mi>J</mi><mfrac><mrow><mi>d</mi><mi>ω</mi></mrow><mrow><mi>d</mi><mi>t</mi></mrow></mfrac><mo>=</mo><msub><mi>Q</mi><mtext>viento</mtext></msub><mo>−</mo><msub><mi>Q</mi><mtext>resistente</mtext></msub>'),
        symbols: `J: inercia de todo lo que gira, ${nf(J / 1e6, 1)} millones de kg·m². ω: velocidad de giro (rad/s). Q: par (N·m).`,
      },
      conditions: [{ label: '8 m/s', inputs: auto(8) }, { label: '10 m/s', inputs: auto(10) }],
      readings: (s) => [['Par del viento', `${nf(s.torque / 1e6, 2)} MN·m`], ['Par en el eje', `${nf(s.shaftTorque / 1e6, 2)} MN·m`], ['Velocidad del rotor', `${nf(s.omega / RPM, 2)} rpm`]],
      question: {
        text: 'Mientras el rotor acelera, ¿cómo es el par del viento?',
        options: ['Igual que el del eje', 'Menor que el del eje', 'Mayor que el del eje'], answer: 2,
        why: 'La diferencia es la que acelera el rotor. Cuando la velocidad se estabiliza, los dos valores vuelven a coincidir.',
      },
    },
    {
      title: 'Un almacén que gira',
      text: [
        'Un rotor en marcha guarda energía. Para acelerarlo hay que dársela, y al frenar la devuelve.',
        'Cuanta más inercia, más tarda en cambiar de velocidad. Aquí puedes duplicar la del rotor. Elige una inercia, espera a que se estabilice y lanza una ráfaga con el botón de abajo.',
      ],
      equation: {
        math: m(`<mi>E</mi><mo>=</mo>${half}<mi>J</mi><msup><mi>ω</mi><mn>2</mn></msup>`),
        symbols: 'E: energía de giro (J). J: inercia (kg·m²). ω: velocidad de giro (rad/s).',
      },
      prompt: 'Con 9 m/s, inercia del rotor', conditions: [{ label: 'La suya', inputs: { ...auto(9), rotorInertia: 1 } }, { label: 'El doble', inputs: { ...auto(9), rotorInertia: 2 } }],
      readings: (s) => [['Velocidad del rotor', `${nf(s.omega / RPM, 2)} rpm`], ['Par del viento', `${nf(s.torque / 1e6, 2)} MN·m`], ['Potencia generada', power(s.electricPower)]],
      question: {
        text: 'Con el doble de inercia y la misma ráfaga, ¿cómo cambia la velocidad?',
        options: ['Cambia menos y más despacio', 'Cambia el doble', 'Cambia igual, porque el viento es el mismo'], answer: 0,
        why: 'El mismo par acelera la mitad a una masa con el doble de inercia. La ráfaga termina antes de que el rotor llegue a ganar mucha velocidad.',
      },
    },
    {
      title: 'Un eje que se retuerce',
      text: [
        'El eje lento parece rígido, pero se comporta como un muelle: el rotor tira de un extremo, el generador del otro, y el eje se retuerce unas décimas de grado.',
        'Como todo muelle con masas en los extremos, puede oscilar. El control evita cambiar el par del generador de golpe para no excitar esa oscilación.',
      ],
      equation: {
        math: m('<msub><mi>Q</mi><mtext>eje</mtext></msub><mo>=</mo><mi>K</mi><mi>γ</mi><mo>+</mo><mi>D</mi><mo>(</mo><msub><mi>ω</mi><mi>r</mi></msub><mo>−</mo><msub><mi>ω</mi><mi>g</mi></msub><mo>)</mo>'),
        symbols: `γ: torsión (rad). K: rigidez, ${nf(NREL.torsionStiffness / 1e6)} MN·m/rad. D: amortiguamiento. ωr y ωg: velocidades del rotor y del generador, vistas desde el eje lento.`,
      },
      views: [['gondola', 'Ver el eje en la góndola']],
      conditions: [{ label: '5 m/s', inputs: auto(5) }, { label: '12 m/s', inputs: auto(12) }],
      readings: (s) => [['Par en el eje', `${nf(s.shaftTorque / 1e6, 2)} MN·m`], ['Torsión', degrees(s.twist, 3)]],
      question: {
        text: 'Si el par en el eje se duplica, ¿qué hace la torsión en régimen estable?',
        options: ['Se duplica', 'Se cuadruplica', 'No cambia, porque el eje es de acero'], answer: 0,
        why: 'Mientras el acero trabaja en su zona elástica, la deformación es proporcional al esfuerzo. Es la ley de Hooke.',
      },
    },
    {
      title: 'Transitorio y régimen permanente',
      text: [
        'Tras un cambio la turbina pasa por un transitorio: velocidad, pares y potencia varían hasta encontrar un nuevo equilibrio, el régimen permanente.',
        'Párala, espera a que se detenga y vuelve a arrancar. Mira en el panel Medidas cuánto tarda la potencia en estabilizarse.',
      ],
      prompt: 'Con 8 m/s, ordena', conditions: [{ label: 'Paro', inputs: { ...auto(8), order: 'paro' } }, { label: 'Marcha', inputs: auto(8) }],
      readings: (s) => [['Velocidad del rotor', `${nf(s.omega / RPM, 2)} rpm`], ['Potencia generada', power(s.electricPower)], ['Estado', STATE[s.status]]],
      question: {
        text: 'Al arrancar, el rotor gira varios segundos sin que se genere nada. ¿Adónde va la energía que capta?',
        options: ['Se pierde en rozamientos', 'Se queda en el rotor, que gira cada vez más rápido', 'Vuelve al viento'], answer: 1,
        why: 'Primero hay que llenar el almacén de energía de giro. A velocidad nominal guarda unos 35 MJ, lo que la turbina produce en 7 segundos a plena potencia.',
      },
    },
  ],
};

const strain = (v: number) => `${nf(v * 100, 2)} %`, once = (s: Sample) => s.omega / (2 * Math.PI);
export const structure: Lesson = {
  id: 'estructura', title: 'Fuerzas y materiales',
  steps: [
    {
      title: 'Una pala que se dobla',
      text: [
        'El empuje del viento dobla la pala hacia la torre, como una caña sujeta por un extremo. El momento flector mide ese esfuerzo: la fuerza por su distancia al punto de apoyo. Es máximo en la raíz.',
        'En el panel Rotor puedes ver la forma de la pala doblada, calculada con la rigidez que publica NREL.',
      ],
      equation: {
        math: m('<mi>M</mi><mo>(</mo><mi>r</mi><mo>)</mo><mo>=</mo><msubsup><mo>∫</mo><mi>r</mi><mi>R</mi></msubsup><mi>q</mi><mo>(</mo><mi>x</mi><mo>)</mo><mo>(</mo><mi>x</mi><mo>−</mo><mi>r</mi><mo>)</mo><mi>d</mi><mi>x</mi><mspace width="1em"/><mfrac><mrow><msup><mi>d</mi><mn>2</mn></msup><mi>w</mi></mrow><mrow><mi>d</mi><msup><mi>r</mi><mn>2</mn></msup></mrow></mfrac><mo>=</mo><mfrac><mi>M</mi><mrow><mi>E</mi><mi>I</mi></mrow></mfrac>'),
        symbols: 'M: momento flector (N·m). q: fuerza por metro (N/m). w: desplazamiento (m). EI: rigidez a flexión (N·m²). El giro añade un tirón hacia fuera que endereza algo la pala; el cálculo lo incluye.',
      },
      views: [['rotor', 'Ver las fuerzas en el rotor']],
      conditions: [{ label: '8 m/s', inputs: auto(8) }, { label: '11,4 m/s', inputs: auto(11.4) }, { label: '20 m/s', inputs: auto(20) }],
      readings: (s) => [['Empuje sobre el rotor', `${nf(s.thrust / 1e3)} kN`], ['Desplazamiento de la punta', `${nf(s.tipDeflection, 1)} m`], ['Paso de pala', degrees(s.pitch)]],
      question: {
        text: '¿Con qué viento se dobla más la pala?',
        options: ['Con 20 m/s, porque es el viento más fuerte', 'Cerca de 11,4 m/s, justo al llegar a los 5 MW', 'Siempre igual'], answer: 1,
        why: 'A partir de ahí el control gira las palas y baja el empuje. Con la punta casi 6 m más cerca de la torre, dejar espacio suficiente entre ambas es un criterio de diseño.',
      },
    },
    {
      title: 'Estirar un material',
      text: [
        'Al doblarse, una cara de la pala se estira y la otra se acorta. La deformación unitaria dice cuánto cambia la longitud respecto a la original.',
        'El módulo de Young, E, indica la tensión que hace falta para lograrla. El acero es unas cinco veces más rígido que la fibra de vidrio con resina, pero pesa unas cuatro veces más.',
      ],
      equation: {
        math: m('<mi>ε</mi><mo>=</mo><mfrac><mrow><mi>M</mi><mi>y</mi></mrow><mrow><mi>E</mi><mi>I</mi></mrow></mfrac><mspace width="1.2em"/><mi>σ</mi><mo>=</mo><mi>E</mi><mi>ε</mi>'),
        symbols: 'ε: deformación unitaria, sin unidades. y: distancia al centro de la sección (m). σ: tensión (Pa). E: 210 GPa el acero; unos 40 GPa la fibra de vidrio en la dirección de las fibras.',
      },
      conditions: [{ label: '6 m/s', inputs: auto(6) }, { label: '11,4 m/s', inputs: auto(11.4) }],
      readings: (s) => [['Deformación máxima', strain(s.bladeStrain)], ['En fibra de vidrio serían', `${nf(s.bladeStrain * 40e3)} MPa`], ['Desplazamiento de la punta', `${nf(s.tipDeflection, 1)} m`]],
      question: {
        text: 'Si el acero es más rígido, ¿por qué las palas son de fibra?',
        options: ['Porque el acero no se puede moldear', 'Porque pesan mucho menos y soportan bien la fatiga', 'Porque la fibra no se deforma'], answer: 1,
        why: 'Cada pala pesa unas 18 toneladas y en cada vuelta su peso la dobla en un sentido y en el otro. Con más masa, ese esfuerzo crecería y habría que reforzar también buje, eje y torre.',
      },
    },
    {
      title: 'La torre aguanta el empuje',
      text: [
        'El empuje actúa a 90 m de altura y la torre es la palanca. En la base, un lado se estira y el otro se comprime.',
        'Un tubo resiste bien porque aleja el material del centro, donde más trabaja. Un acero de construcción habitual, el S355, empieza a deformarse para siempre a unos 355 MPa.',
      ],
      equation: {
        math: m('<mi>σ</mi><mo>=</mo><mfrac><mrow><mi>M</mi><mi>R</mi></mrow><mi>I</mi></mfrac><mspace width="1.2em"/><mi>M</mi><mo>≈</mo><mi>T</mi><mi>H</mi>'),
        symbols: 'σ: tensión en la base (Pa). M: momento flector (N·m). R: radio del tubo (m). I: momento de inercia de la sección (m⁴). T: empuje (N). H: altura de la torre (m).',
      },
      views: [['base', 'Ver la base'], ['conjunto', 'Ver la torre entera']],
      conditions: [{ label: '6 m/s', inputs: auto(6) }, { label: '11,4 m/s', inputs: auto(11.4) }],
      readings: (s) => [['Empuje', `${nf(s.thrust / 1e3)} kN`], ['Tensión por el empuje', `${nf(s.towerStress / 1e6)} MPa`], ['Desplazamiento de la góndola', `${nf(s.sway * 100)} cm`]],
      question: {
        text: 'La tensión queda muy por debajo de 355 MPa. ¿Se podría usar una torre mucho más fina?',
        options: ['Sí, sobra casi todo el acero', 'No: también cuentan tormentas, fatiga, abolladuras y vibraciones', 'No, porque el acero fino se oxida antes'], answer: 1,
        why: 'El funcionamiento normal es solo uno de los casos. Millones de ciclos rompen el acero con tensiones muy inferiores, y un tubo demasiado fino se arruga como una lata.',
      },
    },
    {
      title: 'No empujar al ritmo equivocado',
      text: [
        `Como un columpio, la torre tiene un ritmo propio: ${nf(TOWER_FREQUENCY, 2)} veces por segundo. Si algo la empuja a ese ritmo, cada empujón se suma al anterior. Es la resonancia.`,
        'El rotor empuja una vez por vuelta si está algo desequilibrado, y tres veces por vuelta porque pasan tres palas. Ninguno de los dos ritmos debería quedarse cerca del de la torre.',
      ],
      equation: {
        math: m('<msub><mi>f</mi><mn>0</mn></msub><mo>=</mo><mfrac><mn>1</mn><mrow><mn>2</mn><mi>π</mi></mrow></mfrac><msqrt><mfrac><mi>k</mi><mi>m</mi></mfrac></msqrt>'),
        symbols: 'f₀: frecuencia propia (Hz). k: rigidez de la torre en la góndola (N/m). m: masa equivalente (kg).',
      },
      conditions: [{ label: '3,5 m/s', inputs: auto(3.5) }, { label: '12 m/s', inputs: auto(12) }],
      readings: (s) => [['Una vez por vuelta', `${nf(once(s), 2)} Hz`], ['Tres veces por vuelta', `${nf(3 * once(s), 2)} Hz`], ['Torre', `${nf(TOWER_FREQUENCY, 2)} Hz`]],
      question: {
        text: 'Con 12 m/s, ¿dónde queda el ritmo de la torre?',
        options: ['Entre los dos ritmos del rotor', 'Por encima de los dos', 'Coincide con el de las tres palas'], answer: 0,
        why: 'Queda entre 0,20 y 0,60 Hz. Con poco viento el paso de las tres palas sí se acerca a 0,34 Hz, y por eso el control evita que el rotor gire más despacio de unas 7 rpm.',
      },
    },
  ],
};

const site = (mean: number, shape = 2, losses = 0.1) => ({ mean, shape, losses });
const gwh = (j: number) => `${nf(j / MWH / 1e3, 1)} GWh`;
const yearly = (f: (a: NonNullable<Context['annual']>) => [string, string][]) => (_: Sample, c: Context): [string, string][] => (c.annual ? f(c.annual) : [['Curva de potencia', 'calculándose']]);
const FULL = Math.ceil(WIND.rated);
export const energy: Lesson = {
  id: 'energia', title: 'La energía de un año',
  steps: [
    {
      title: 'Cuántas horas sopla cada viento',
      text: [
        'Para saber qué producirá una turbina no basta el viento medio: hay que saber cuántas horas al año sopla cada velocidad.',
        'La distribución de Weibull lo describe con dos números: el viento medio y un factor de forma, k, mayor cuanto más regular es el viento. Los vientos flojos son frecuentes y los muy fuertes, raros. La gráfica está al final del panel Energía.',
      ],
      equation: {
        math: m('<mi>F</mi><mo>(</mo><mi>v</mi><mo>)</mo><mo>=</mo><mn>1</mn><mo>−</mo><msup><mi>e</mi><mrow><mo>−</mo><msup><mrow><mo>(</mo><mi>v</mi><mo>/</mo><mi>A</mi><mo>)</mo></mrow><mi>k</mi></msup></mrow></msup>'),
        symbols: 'F: fracción del tiempo con viento por debajo de v. A: velocidad de escala, algo mayor que la media (m/s). k: factor de forma; cerca de 2 en muchos lugares.',
      },
      prompt: 'Lugar con viento medio de', conditions: [{ label: '6 m/s', site: site(6) }, { label: '8,5 m/s', site: site(8.5) }],
      readings: yearly((a) => [['Horas al año con menos de 3 m/s', `${nf(a.bins.slice(0, 3).reduce((t, b) => t + b.hours, 0))} h`], [`Horas con más de ${FULL} m/s`, `${nf(a.bins.slice(FULL).reduce((t, b) => t + b.hours, 0))} h`], ['Energía neta de un año', gwh(a.net)]]),
      question: {
        text: 'Con 8,5 m/s de media, ¿pasa la turbina la mayor parte del año a plena potencia?',
        options: ['Sí', 'No: menos de una cuarta parte', 'No: nunca llega'], answer: 1,
        why: 'Más de tres cuartas partes del año el viento queda por debajo de 12 m/s. Por eso importa tanto rendir bien con vientos medios.',
      },
    },
    {
      title: 'Cuánto se aprovecha la máquina',
      text: [
        'El factor de capacidad compara la energía de un año con la que daría la turbina a plena potencia todas las horas.',
        'No es un rendimiento. No dice si la turbina convierte bien el viento, sino cuánto viento tiene el lugar en relación con el tamaño del generador.',
      ],
      equation: {
        math: m('<mtext>FC</mtext><mo>=</mo><mfrac><msub><mi>E</mi><mtext>año</mtext></msub><mrow><msub><mi>P</mi><mtext>nominal</mtext></msub><mo>·</mo><mn>8766</mn><mspace width=".2em"/><mtext>h</mtext></mrow></mfrac>'),
        symbols: 'FC: factor de capacidad. E: energía neta del año (MWh). P: potencia nominal, 5 MW. Un año medio tiene 8.766 horas.',
      },
      prompt: 'Lugar con viento medio de', conditions: [{ label: '6 m/s', site: site(6) }, { label: '7,5 m/s', site: site(7.5) }, { label: '9 m/s', site: site(9) }],
      readings: yearly((a) => [['Energía neta de un año', gwh(a.net)], ['Factor de capacidad', `${nf(a.capacity * 100)} %`]]),
      question: {
        text: 'Una turbina tiene un factor de capacidad del 33 %. ¿Qué significa?',
        options: ['Que está parada dos tercios del año', 'Que capta un tercio de la energía del viento', 'Que da un tercio de lo que daría siempre a plena potencia'], answer: 2,
        why: 'Gira casi todo el año, pero muchas horas a carga parcial. La media resulta ser un tercio de la potencia nominal.',
      },
    },
    {
      title: 'Un poco más de viento',
      text: [
        'La potencia del viento crece con el cubo de su velocidad, pero la turbina no pasa de 5 MW. La energía anual queda entre esas dos tendencias.',
        'Compara dos lugares cuyo viento medio se diferencia en un 10 %.',
      ],
      prompt: 'Lugar con viento medio de', conditions: [{ label: '7 m/s', site: site(7) }, { label: '7,7 m/s', site: site(7.7) }],
      readings: yearly((a) => [['Energía neta de un año', gwh(a.net)], ['Factor de capacidad', `${nf(a.capacity * 100, 1)} %`]]),
      question: {
        text: 'Con un 10 % más de viento, ¿cuánta energía más se produce en un año?',
        options: ['Un 10 %', 'Cerca de un 20 %', 'Un 33 %, porque 1,1³ = 1,33'], answer: 1,
        why: 'El cubo se nota con poco viento, pero no en las horas a plena potencia. Por eso se mide el viento de un lugar durante un año antes de invertir en él.',
      },
    },
    {
      title: 'Lo que resta un parque',
      text: [
        'Una turbina deja detrás una estela de aire más lento y revuelto. La que está a su espalda produce menos. A eso se suman averías, revisiones y pérdidas en los cables.',
        'Aquí todo ello se resume en un porcentaje que eliges tú. El simulador no calcula la estela de otras turbinas.',
      ],
      equation: { math: m('<msub><mi>E</mi><mtext>neta</mtext></msub><mo>=</mo><msub><mi>E</mi><mtext>bruta</mtext></msub><mo>(</mo><mn>1</mn><mo>−</mo><mi>p</mi><mo>)</mo>'), symbols: 'p: fracción perdida por estelas, paradas y cables. Suele estar entre 0,1 y 0,2.' },
      prompt: 'Con 7,5 m/s de media, pérdidas del', conditions: [{ label: '5 %', site: site(7.5, 2, 0.05) }, { label: '20 %', site: site(7.5, 2, 0.2) }],
      readings: yearly((a) => [['Energía bruta', gwh(a.gross)], ['Energía neta', gwh(a.net)], ['Factor de capacidad', `${nf(a.capacity * 100, 1)} %`]]),
      question: {
        text: 'En un parque, ¿qué se gana separando más las turbinas?',
        options: ['Menos pérdidas por estela, a cambio de más terreno y cable', 'Más viento medio en todo el lugar', 'Un factor de forma mayor'], answer: 0,
        why: 'La estela se mezcla con el aire de alrededor y se recupera con la distancia. El diseño busca un equilibrio entre esa ganancia y el coste.',
      },
    },
  ],
};

const vibrations = (s: Sample): [string, string][] => [['Paso de cada pala', `${nf(s.omega / (2 * Math.PI), 2)} Hz`], ['Paso de las tres palas', `${nf((3 * s.omega) / (2 * Math.PI), 2)} Hz`], ['Vibración de la góndola', `${nf(s.vibration * 100, 1)} cm/s²`]];
export const upkeep: Lesson = {
  id: 'mantenimiento', title: 'Mantener y optimizar',
  steps: [
    {
      title: 'Escuchar la máquina',
      text: [
        'Cada pieza vibra a su propio ritmo. El rotor marca uno por vuelta y las tres palas, otro tres veces más rápido. La torre y las palas tienen además su frecuencia propia, a la que oscilan si se las empuja.',
        'Separar una vibración en ritmos se llama hacer su espectro. Si aparece uno nuevo o crece uno conocido, se sabe dónde mirar. Tienes el espectro en vivo en el panel Vida.',
      ],
      equation: { math: m('<msub><mi>f</mi><mrow><mn>3</mn><mi>P</mi></mrow></msub><mo>=</mo><mfrac><mrow><mn>3</mn><mi>n</mi></mrow><mn>60</mn></mfrac>'), symbols: 'f: frecuencia con la que pasan las tres palas (Hz). n: velocidad del rotor (rpm).' },
      conditions: [{ label: '7 m/s', inputs: auto(7) }, { label: '14 m/s', inputs: auto(14) }],
      readings: (s) => [['Rotor', `${nf(s.omega / RPM, 1)} rpm`], ...vibrations(s)],
      question: {
        text: 'Con el rotor a 12,1 rpm, el espectro muestra un pico en 0,6 Hz. ¿De dónde viene?',
        options: ['De la oscilación propia de la torre', 'Del paso de las tres palas', 'De una sola pala que pesa más que las otras'], answer: 1,
        why: '3 · 12,1 / 60 = 0,605 Hz. La torre oscila a unos 0,34 Hz, y una pala distinta de las otras se notaría una vez por vuelta, a 0,2 Hz.',
      },
    },
    {
      title: 'Cada ciclo cuenta',
      text: [
        'Una pieza puede romperse con cargas que aguantaría sin problema una sola vez. Cada ciclo abre un poco más las grietas pequeñas: es la fatiga.',
        'El daño crece mucho más deprisa que la carga. En la fibra de vidrio de la pala crece aproximadamente con la potencia 10. Compara el viento constante con el turbulento y mira la fatiga en el panel Vida al cabo de un minuto.',
      ],
      equation: { math: m('<mfrac><msub><mi>N</mi><mn>2</mn></msub><msub><mi>N</mi><mn>1</mn></msub></mfrac><mo>=</mo><msup><mrow><mo>(</mo><mfrac><msub><mi>S</mi><mn>1</mn></msub><msub><mi>S</mi><mn>2</mn></msub></mfrac><mo>)</mo></mrow><mi>m</mi></msup>'), symbols: 'N: ciclos hasta la rotura. S: amplitud de la carga. m: exponente del material, cerca de 10 en la fibra de vidrio y de 4 en el acero soldado.' },
      prompt: 'Con 12 m/s, viento', conditions: [{ label: 'Constante', inputs: auto(12) }, { label: 'Turbulento', inputs: { ...auto(12), turbulence: 0.16 } }],
      readings: (s) => [['Viento', `${nf(s.wind, 1)} m/s`], ['Flexión en la raíz de la pala', `${nf(s.bending / 1e6, 1)} MN·m`], ['Punta de la pala', `${nf(s.tipDeflection, 1)} m`]],
      question: {
        text: 'Si los ciclos de carga de la pala aumentan un 10 %, ¿qué pasa con su vida?',
        options: ['Baja un 10 %', 'Baja a menos de la mitad', 'No cambia mientras no se supere el límite de rotura'], answer: 1,
        why: '(1/1,1)¹⁰ = 0,39: dura en torno al 40 % de lo que duraba. Por eso reducir un poco las cargas compensa tanto.',
      },
    },
    {
      title: 'Reparar antes de que rompa',
      text: [
        'Una avería por sorpresa cuesta más que un cambio planificado: hay que conseguir la pieza y la grúa mientras la turbina está parada. Se puede cambiar a una edad fija o vigilar la máquina y actuar cuando avise.',
        'Avería la refrigeración, acelera el tiempo y observa cuánto margen hay entre el primer aviso, a 75 °C, y la parada, a 85 °C. Ese margen es lo que aprovecha el mantenimiento por estado.',
      ],
      equation: { math: m('<mi>D</mi><mo>=</mo><mfrac><mtext>TEF</mtext><mrow><mtext>TEF</mtext><mo>+</mo><mtext>TR</mtext></mrow></mfrac>'), symbols: 'D: disponibilidad, fracción del tiempo en la que la máquina puede funcionar. TEF: tiempo medio entre fallos. TR: tiempo medio de reparación, en la misma unidad.' },
      prompt: 'Con 13 m/s, refrigeración de la multiplicadora', conditions: [{ label: 'Bien', inputs: auto(13) }, { label: 'Averiada', inputs: { ...auto(13), fault: 'multiplicadora' } }],
      readings: (s) => [['Aceite de la multiplicadora', `${nf(s.oil, 1)} °C`], ['Estado', STATE[s.status]], ['Avisos', nf(s.alarms.length)]],
      question: {
        text: 'Una pieza falla al azar, sin desgastarse. ¿Sirve de algo cambiarla cada cinco años?',
        options: ['Sí, una pieza nueva siempre falla menos', 'No: la nueva tiene la misma probabilidad de fallar', 'Sí, pero solo si es barata'], answer: 1,
        why: 'Cambiar por edad solo ayuda si hay desgaste. Compruébalo en el panel Vida: con un factor de forma de 1, la edad fija siempre cuesta más que esperar.',
      },
    },
    {
      title: 'Elegir un equilibrio',
      text: [
        'Optimizar no es maximizar una sola cosa. Cerca de 11,4 m/s el empuje llega a su máximo. Si las palas se giran un poco antes, sufren menos, pero se pierde algo de energía.',
        'Compara la turbina normal con un recorte del 15 %. En el panel Vida puedes calcular lo que cuesta cada recorte en un año.',
      ],
      prompt: 'Con 11,4 m/s, recorte del empuje', conditions: [{ label: 'Ninguno', inputs: auto(11.4) }, { label: '15 %', inputs: { ...auto(11.4), shaving: 0.15 } }],
      readings: (s) => [['Empuje', `${nf(s.thrust / 1e3)} kN`], ['Punta de la pala', `${nf(s.tipDeflection, 1)} m`], ['Paso', degrees(s.pitch)], ['Potencia', power(s.electricPower)]],
      question: {
        text: '¿Por qué la energía de un año baja mucho menos que la potencia a 11,4 m/s?',
        options: ['Porque el recorte solo actúa en vientos cercanos al nominal', 'Porque el generador compensa la pérdida', 'Porque con menos empuje el viento va más rápido'], answer: 0,
        why: 'Con poco viento el empuje ya es bajo y con mucho las palas ya están giradas. La pérdida se limita a los vientos intermedios, que son una parte pequeña del año.',
      },
    },
  ],
};
