/** Catálogo de componentes: textos y datos de las fichas. Los valores salen de la ficha de la turbina. */
import {
  GEARBOX as G, GEARBOX_LOSS, GENERATOR, NREL, gearboxRatio, highSpeedOffset, hubHeight, planetaryRatio, synchronousRpm, towerSections, type Source,
} from '../model/turbine';
import { shaftSpeeds } from '../engine/kinematics';

export type SystemId = 'rotor' | 'transmision' | 'generador' | 'electrico' | 'gondola' | 'orientacion' | 'control' | 'estructura';

export const SYSTEMS: Record<SystemId, { name: string; color: string }> = {
  rotor: { name: 'Rotor', color: '#4f8fbf' },
  transmision: { name: 'Transmisión', color: '#c98a2b' },
  generador: { name: 'Generador', color: '#b4573c' },
  electrico: { name: 'Sistema eléctrico', color: '#7a62b8' },
  gondola: { name: 'Góndola', color: '#6f8791' },
  orientacion: { name: 'Orientación', color: '#3f9a86' },
  control: { name: 'Medida y control', color: '#b0488a' },
  estructura: { name: 'Torre y cimentación', color: '#7f8a74' },
};

export interface Datum { label: string; value: string; source: Source }
export interface PartInfo {
  id: string; name: string; system: SystemId;
  /** Carcasas y cubiertas: se vuelven translúcidas y se cortan para dejar ver el interior. */
  shell?: boolean;
  /** Piezas huecas que se cortan pero no se vuelven translúcidas. */
  hollow?: boolean;
  what: string; how: string; data: Datum[];
}

const nf = (v: number, d = 0) => v.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always' });
const maxChord = Math.max(...NREL.blade.map((b) => b.chord));
const base = towerSections[0], top = towerSections[towerSections.length - 1];
const rated = shaftSpeeds(NREL.ratedRotorSpeed);
const stageData = (s: typeof G.stage1 | typeof G.stage2, speedIn: number): Datum[] => [
  { label: 'Relación', value: `${nf(planetaryRatio(s), 0)}:1 (1 + ${s.ring}/${s.sun})`, source: 'supuesto' },
  { label: 'Dientes sol / satélite / corona', value: `${s.sun} / ${s.planet} / ${s.ring}`, source: 'supuesto' },
  { label: 'Velocidad de salida en nominal', value: `${nf(speedIn * planetaryRatio(s), 1)} rpm`, source: 'derivado' },
];

export const PARTS: PartInfo[] = [
  { id: 'palas', name: 'Palas', system: 'rotor',
    what: 'Perfiles alares de material compuesto que extraen energía cinética del viento.',
    how: 'El aire genera sustentación sobre cada sección. Su componente en el sentido de giro produce par; la componente en la dirección del viento produce empuje. La pala está torsionada porque la velocidad de giro crece hacia la punta y cambia la dirección del aire que recibe cada sección.',
    data: [
      { label: 'Radio en la punta', value: `${nf(NREL.tipRadius)} m`, source: 'nrel' },
      { label: 'Longitud', value: `${nf(NREL.tipRadius - NREL.hubRadius, 1)} m`, source: 'nrel' },
      { label: 'Cuerda máxima', value: `${nf(maxChord, 2)} m`, source: 'nrel' },
      { label: 'Torsión, de raíz a punta', value: `${nf(NREL.blade[0].twist, 1)}° a ${nf(NREL.blade.at(-1)!.twist, 1)}°`, source: 'nrel' },
      { label: 'Perfiles', value: 'DU40 a DU21 y NACA 64', source: 'nrel' },
    ] },
  { id: 'buje', name: 'Buje', system: 'rotor', hollow: true,
    what: 'Pieza de fundición que une las tres palas con el eje lento.',
    how: 'Transmite el par al eje y soporta la flexión que producen el peso y el empuje de las palas. Cada cara plana aloja el rodamiento que permite girar la pala sobre sí misma.',
    data: [
      { label: 'Radio hasta la raíz de pala', value: `${nf(NREL.hubRadius, 1)} m`, source: 'nrel' },
      { label: 'Masa', value: `${nf(NREL.hubMass / 1000, 1)} t`, source: 'nrel' },
      { label: 'Inercia respecto al eje', value: `${nf(NREL.hubInertia)} kg·m²`, source: 'nrel' },
      { label: 'Conicidad del rotor', value: `${nf(NREL.precone, 1)}° a barlovento`, source: 'nrel' },
    ] },
  { id: 'cono', name: 'Cono del buje', system: 'rotor', shell: true,
    what: 'Cubierta de fibra de vidrio que protege el buje de la intemperie.',
    how: 'Gira con el rotor y suaviza el paso del aire por el centro. No transmite cargas de la turbina.',
    data: [{ label: 'Forma y espesor', value: 'Proporciones habituales', source: 'representativo' }] },
  { id: 'rodamientos-paso', name: 'Rodamientos de paso', system: 'rotor',
    what: 'Coronas de giro entre cada pala y el buje.',
    how: 'Permiten cambiar el ángulo de paso: la inclinación de la pala respecto al plano del rotor. Su dentado interior recibe el movimiento de los motores de paso.',
    data: [
      { label: 'Diámetro de raíz de pala', value: `${nf(NREL.blade[0].chord, 2)} m`, source: 'nrel' },
      { label: 'Recorrido', value: '0° a 90°', source: 'nrel' },
    ] },
  { id: 'motores-paso', name: 'Accionamientos de paso', system: 'rotor',
    what: 'Un motorreductor por pala, montado dentro del buje.',
    how: 'Giran las palas para limitar la potencia con viento fuerte. A 90° la pala queda en bandera, casi sin par: es el freno principal de la turbina, y cada pala puede frenar por separado.',
    data: [{ label: 'Tipo', value: 'Eléctrico, con batería de emergencia', source: 'supuesto' }] },
  { id: 'eje-lento', name: 'Eje lento', system: 'transmision',
    what: 'Eje principal que lleva el par del rotor a la multiplicadora.',
    how: 'Gira despacio y con un par enorme. Se comporta como un muelle de torsión: se retuerce ligeramente, y esa flexibilidad produce una oscilación propia del tren de potencia.',
    data: [
      { label: 'Velocidad nominal', value: `${nf(rated.rotor, 1)} rpm`, source: 'nrel' },
      { label: 'Rigidez equivalente a torsión', value: `${nf(NREL.torsionStiffness / 1e6, 1)} MN·m/rad`, source: 'nrel' },
      { label: 'Inclinación del eje', value: `${nf(NREL.shaftTilt)}°`, source: 'nrel' },
    ] },
  { id: 'rodamientos-principales', name: 'Rodamientos principales', system: 'transmision',
    what: 'Dos apoyos que sostienen el eje lento sobre la bancada.',
    how: 'El delantero absorbe el empuje del rotor y casi todo su peso. El trasero limita la flexión que llega a la multiplicadora.',
    data: [{ label: 'Disposición', value: 'Dos apoyos en la bancada', source: 'supuesto' }] },
  { id: 'multiplicadora', name: 'Carcasa de la multiplicadora', system: 'transmision', shell: true,
    what: 'Caja de fundición que aloja los engranajes y el aceite.',
    how: `Eleva la velocidad del rotor a la que necesita el generador. Al multiplicar la velocidad por ${nf(gearboxRatio)}, el par se divide casi en la misma proporción; la diferencia son pérdidas.`,
    data: [
      { label: 'Relación total', value: `${nf(gearboxRatio)}:1`, source: 'nrel' },
      { label: 'Etapas', value: 'Dos planetarias y una paralela', source: 'supuesto' },
      { label: 'Pérdidas en nominal', value: `${nf((GEARBOX_LOSS.mesh + GEARBOX_LOSS.friction) * 100, 1)} % aprox.`, source: 'supuesto' },
      { label: 'Dentado', value: 'Recto en el modelo; helicoidal en máquinas reales', source: 'representativo' },
    ] },
  { id: 'etapa-1', name: 'Primera etapa planetaria', system: 'transmision',
    what: 'Tres satélites giran entre una corona fija y un sol central.',
    how: 'El eje lento mueve el portasatélites. Los satélites ruedan por la corona fija y arrastran al sol. El par se reparte entre los tres, por lo que la etapa resulta compacta.',
    data: stageData(G.stage1, rated.rotor) },
  { id: 'etapa-2', name: 'Segunda etapa planetaria', system: 'transmision',
    what: 'Repite el esquema de la primera con piezas menores.',
    how: 'Recibe más velocidad y menos par, así que puede tener dientes más pequeños.',
    data: stageData(G.stage2, rated.intermediate1) },
  { id: 'etapa-3', name: 'Etapa paralela', system: 'transmision',
    what: 'Rueda y piñón de ejes paralelos que mueven el eje rápido.',
    how: 'Desplaza la salida respecto al eje principal, lo que deja libre el centro para pasar cables hacia el rotor. También invierte el sentido de giro.',
    data: [
      { label: 'Dientes rueda / piñón', value: `${G.stage3.wheel} / ${G.stage3.pinion}`, source: 'supuesto' },
      { label: 'Relación', value: `${nf(G.stage3.wheel / G.stage3.pinion, 2)}:1`, source: 'supuesto' },
      { label: 'Distancia entre ejes', value: `${nf(highSpeedOffset, 2)} m`, source: 'supuesto' },
    ] },
  { id: 'freno', name: 'Freno mecánico', system: 'transmision',
    what: 'Disco y pinza situados en el eje rápido.',
    how: 'Actúa donde el par es menor. Sirve para inmovilizar el rotor y apoyar una parada de emergencia, después de que las palas se pongan en bandera.',
    data: [{ label: 'Posición', value: 'Salida de la multiplicadora', source: 'supuesto' }] },
  { id: 'eje-rapido', name: 'Eje rápido y acoplamiento', system: 'transmision',
    what: 'Une la multiplicadora con el generador.',
    how: 'El acoplamiento flexible admite pequeñas desalineaciones y aísla eléctricamente el generador de la multiplicadora.',
    data: [
      { label: 'Velocidad nominal', value: `${nf(rated.generator, 1)} rpm`, source: 'nrel' },
      { label: 'Sentido de giro', value: 'Contrario al del rotor', source: 'derivado' },
    ] },
  { id: 'generador-carcasa', name: 'Carcasa del generador', system: 'generador', shell: true,
    what: 'Envolvente que soporta el estátor y guía el aire de refrigeración.',
    how: 'Evacua el calor de las pérdidas en el cobre y el hierro.',
    data: [
      { label: 'Rendimiento total en nominal', value: `${nf(NREL.generatorEfficiency * 100, 1)} %`, source: 'nrel' },
      { label: 'Tensión del estátor', value: `${GENERATOR.statorVoltage} V`, source: 'supuesto' },
    ] },
  { id: 'estator', name: 'Estátor', system: 'generador',
    what: 'Parte fija: núcleo de chapa magnética con tres devanados de cobre.',
    how: 'Se conecta directamente a la red. Sus corrientes trifásicas crean un campo magnético que gira a la velocidad de sincronismo.',
    data: [
      { label: 'Polos', value: `${GENERATOR.poles}`, source: 'supuesto' },
      { label: 'Frecuencia de red', value: `${GENERATOR.gridFrequency} Hz`, source: 'supuesto' },
      { label: 'Velocidad de sincronismo', value: `${nf(synchronousRpm)} rpm`, source: 'derivado' },
      { label: 'Ranuras', value: `${GENERATOR.statorSlots}`, source: 'supuesto' },
    ] },
  { id: 'rotor-generador', name: 'Rotor del generador', system: 'generador',
    what: 'Parte giratoria, también con devanado trifásico.',
    how: 'La diferencia entre su velocidad y la del campo se llama deslizamiento. El convertidor alimenta este devanado a la frecuencia de deslizamiento, y así la turbina puede variar su velocidad con el estátor unido a la red.',
    data: [
      { label: 'Inercia', value: `${nf(NREL.generatorInertia, 1)} kg·m²`, source: 'nrel' },
      { label: 'Deslizamiento en nominal', value: `${nf(rated.slip * 100, 1)} %`, source: 'derivado' },
      { label: 'Ranuras', value: `${GENERATOR.rotorSlots}`, source: 'supuesto' },
    ] },
  { id: 'anillos', name: 'Anillos rozantes', system: 'generador',
    what: 'Tres anillos de cobre con escobillas de grafito.',
    how: 'Llevan la corriente entre el convertidor, que está fijo, y el devanado del rotor, que gira. Las escobillas se desgastan y exigen mantenimiento periódico.',
    data: [
      { label: 'Número de anillos', value: '3, uno por fase', source: 'supuesto' },
      { label: 'Espiras estátor / rotor', value: nf(GENERATOR.turnsRatio, 1), source: 'supuesto' },
    ] },
  { id: 'convertidor', name: 'Convertidor de potencia', system: 'electrico',
    what: 'Dos convertidores electrónicos unidos por un bus de corriente continua.',
    how: 'Regula las corrientes del rotor y, con ellas, el par y la potencia reactiva. Solo maneja la potencia de deslizamiento, una fracción de la total.',
    data: [
      { label: 'Tipo', value: 'Parcial, para DFIG', source: 'supuesto' },
      { label: 'Ubicación', value: 'Base de la torre', source: 'representativo' },
    ] },
  { id: 'transformador', name: 'Transformador', system: 'electrico',
    what: 'Eleva la tensión para llevar la energía a la red del parque.',
    how: 'A más tensión, menos corriente para la misma potencia y menos pérdidas en los cables.',
    data: [{ label: 'Ubicación', value: 'Base de la torre', source: 'representativo' }] },
  { id: 'cables', name: 'Cables de potencia', system: 'electrico',
    what: 'Bajan la energía del generador por el interior de la torre.',
    how: 'Se retuercen cuando la góndola gira. El control cuenta las vueltas y desenrolla el cable cuando hace falta.',
    data: [{ label: 'Trazado', value: 'Esquemático', source: 'representativo' }] },
  { id: 'cubierta', name: 'Cubierta de la góndola', system: 'gondola', shell: true,
    what: 'Carcasa de fibra de vidrio que protege la maquinaria.',
    how: 'Resguarda de la lluvia, el ruido y el polvo. Las cargas pasan por la bancada, no por la cubierta.',
    data: [
      { label: 'Masa de la góndola completa', value: `${nf(NREL.nacelleMass / 1000)} t`, source: 'nrel' },
      { label: 'Forma', value: 'Proporciones habituales', source: 'representativo' },
    ] },
  { id: 'bancada', name: 'Bancada', system: 'gondola',
    what: 'Estructura que sostiene toda la maquinaria.',
    how: 'Recoge las cargas del rotor en los rodamientos principales y las lleva a la torre a través del sistema de orientación.',
    data: [{ label: 'Diseño', value: 'Fundición delantera y bastidor trasero', source: 'representativo' }] },
  { id: 'refrigeracion', name: 'Refrigeración', system: 'gondola',
    what: 'Radiador situado sobre la góndola.',
    how: 'Disipa al aire el calor del aceite de la multiplicadora y del generador.',
    data: [{ label: 'Tipo', value: 'Radiador exterior', source: 'representativo' }] },
  { id: 'corona-orientacion', name: 'Corona de orientación', system: 'orientacion',
    what: 'Rodamiento dentado entre la torre y la góndola.',
    how: 'Permite encarar el rotor al viento. Con el rotor desalineado, la potencia cae y aumentan las cargas alternas.',
    data: [
      { label: 'Diámetro de la torre en la cabeza', value: `${nf(2 * top.outerRadius, 2)} m`, source: 'derivado' },
      { label: 'Velocidad de giro', value: 'Lenta: décimas de grado por segundo', source: 'representativo' },
    ] },
  { id: 'motores-orientacion', name: 'Motores de orientación', system: 'orientacion',
    what: 'Cuatro motorreductores fijados a la bancada.',
    how: 'Sus piñones engranan con la corona fija de la torre y hacen girar toda la góndola.',
    data: [{ label: 'Número', value: '4', source: 'representativo' }] },
  { id: 'sensores', name: 'Anemómetro y veleta', system: 'control',
    what: 'Miden la velocidad y la dirección del viento.',
    how: 'Trabajan detrás del rotor, donde el aire ya está perturbado, así que su lectura necesita corrección. Se usan para orientar la góndola y decidir arranques y paradas.',
    data: [{ label: 'Posición', value: 'Parte trasera de la góndola', source: 'representativo' }] },
  { id: 'armario-control', name: 'Armario de control', system: 'control',
    what: 'Contiene el autómata programable (PLC) que gobierna la turbina.',
    how: 'Lee los sensores, calcula las consignas de paso, par y orientación, y vigila las protecciones.',
    data: [{ label: 'Ubicación', value: 'Góndola', source: 'representativo' }] },
  { id: 'torre', name: 'Torre', system: 'estructura', shell: true,
    what: 'Tubo cónico de acero que eleva el rotor hasta vientos más intensos.',
    how: 'Trabaja como una viga empotrada en la base: el empuje del rotor la flexiona, y el momento es máximo abajo. Por eso el diámetro y el espesor crecen hacia la base.',
    data: [
      { label: 'Altura de la torre', value: `${nf(NREL.towerHeight, 1)} m`, source: 'nrel' },
      { label: 'Altura del buje', value: `${nf(hubHeight, 1)} m`, source: 'derivado' },
      { label: 'Diámetro en base y cabeza', value: `${nf(2 * base.outerRadius, 2)} y ${nf(2 * top.outerRadius, 2)} m`, source: 'derivado' },
      { label: 'Espesor en base y cabeza', value: `${nf(base.thickness * 1000, 1)} y ${nf(top.thickness * 1000, 1)} mm`, source: 'derivado' },
    ] },
  { id: 'cimentacion', name: 'Cimentación', system: 'estructura',
    what: 'Zapata de hormigón armado enterrada.',
    how: 'Su peso y su anchura evitan el vuelco provocado por el empuje del rotor.',
    data: [{ label: 'Dimensiones', value: '20 m de diámetro, no calculadas', source: 'representativo' }] },
];

export const PART_BY_ID = Object.fromEntries(PARTS.map((p) => [p.id, p])) as Record<string, PartInfo>;

export const SOURCE_LABEL: Record<Source, { name: string; help: string }> = {
  nrel: { name: 'NREL', help: 'Dato publicado de la turbina de referencia NREL 5 MW' },
  derivado: { name: 'Calculado', help: 'Obtenido por cálculo a partir de otros datos de la ficha' },
  supuesto: { name: 'Supuesto', help: 'Elección de este proyecto: NREL no define este dato' },
  representativo: { name: 'Representativo', help: 'Geometría o dato orientativo, sin plano publicado' },
};
