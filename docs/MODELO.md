# Modelo: hipótesis y límites

## Procedencia de los datos

Cada dato mostrado lleva una etiqueta: **NREL** (publicado), **Calculado**, **Supuesto** (decisión del proyecto)
o **Representativo** (sin plano publicado).

## Marcos y signos

- Escena: Y hacia arriba, X hacia sotavento con orientación 0°, origen en la base de la torre.
- Eje del rotor: inclinado 5°; el buje queda más alto que la multiplicadora.
- Giro del rotor: positivo según la mano derecha sobre el eje a sotavento, es decir, horario visto desde barlovento.
- Paso: 0° en operación y 90° en bandera; al aumentar, el borde de ataque gira hacia barlovento.
- Orientación: positiva en sentido horario vista desde arriba.

## Geometría

- **Pala:** cuerda, torsión y perfiles de NREL. Entre secciones se usa interpolación cúbica monótona, que pasa por todos
  los puntos. Eje de paso en el 50 % de la cuerda en la raíz y en el 37,5 % en la zona de perfiles, deducido de los
  desplazamientos del centro aerodinámico del fichero de NREL. El medio metro final se redondea por estética.
- **Torre:** NREL da masa y rigidez por metro. Con E = 210 GPa y 8.500 kg/m³ y tubo de pared delgada se obtienen
  5,97 m y 35 mm en la base, y 3,85 m y 25 mm en la cabeza (diámetros medios).
- **Interior de la góndola, buje, cimentación y equipos eléctricos:** representativos.

## Multiplicadora

Dos etapas planetarias con corona fija (24/36/96 dientes, 5:1 cada una) y una paralela (97/25). El producto es 97 exacto.
Los perfiles son de evolvente a 20° y el engrane se comprueba en las pruebas. Los dientes son rectos;
en una máquina real serían helicoidales.

## Viento

- Velocidad a la altura del buje y perfil vertical V(z) = V_buje·(z/H)^α. Densidad fija de 1,225 kg/m³.
- Al cambiar el viento a mano, el valor real se acerca al pedido a 1 m/s por segundo (supuesto): un salto instantáneo
  en todo el rotor no es realista.
- Ráfaga: ráfaga extrema de operación de IEC 61400-1, clase I y turbulencia B, de 10,5 s.
- Turbulencia: componente longitudinal con el espectro de Kaimal y la desviación típica del modelo normal de IEC 61400-1,
  sintetizada como suma de 80 senos de fase fija que el viento arrastra a su velocidad media (hipótesis de Taylor). Es
  siempre la misma para un mismo recorrido, así que los ensayos son repetibles. Los remolinos menores que el rotor se
  atenúan con un filtro simplificado que deja un 61 % de la varianza. Todo el rotor ve la misma fluctuación: no se
  representa que cada pala corte remolinos distintos, por lo que las cargas a 1 y 3 veces por vuelta quedan por debajo.
- **No hay sombra de torre ni estelas de otras turbinas.**

## Aerodinámica

Método del elemento de pala y cantidad de movimiento (BEM), cuasiestacionario, en 17 secciones por pala. Cada sección se
resuelve con la ecuación única de Ning, pérdidas de Prandtl en punta y buje y corrección de Buhl. Incluye conicidad,
inclinación, desalineación y perfil vertical, evaluados en el azimut real de cada pala.

Comparación con la tabla Cp de ROSCO, calculada con otro programa (CCBlade), en 225 puntos con perfil 0,2:

| | Este modelo | ROSCO |
|---|---|---|
| Cp máximo | 0,469 (TSR 7,5; paso 0°) | 0,466 (TSR 7,5; paso 0°) |
| Error cuadrático medio de Cp | 0,005 | |

Sin inclinación, conicidad ni perfil vertical el mismo método da 0,488: esas tres condiciones explican la diferencia entre
valores publicados. Límites: no hay retardo de la estela ni pérdida dinámica, así que en transitorios rápidos las cargas
son aproximadas. Con desalineación no se corrige la estela oblicua; por encima de 45° de error medio la turbina se para, y a partir de
unos 30° el resultado es orientativo.

## Dinámica y control

- Dos masas, rotor y generador, unidas por un eje con la rigidez y el amortiguamiento de NREL. Frecuencia propia de
  torsión: 2,2 Hz, comprobada en las pruebas. Palas rígidas hasta la fase 8.
- Parada, la transmisión no gira hacia atrás.
- Runge-Kutta 4 con paso de 20 ms. Con la mitad de paso, el pico de velocidad cambia menos del 0,1 %.
- Balance comprobado: energía captada = generador + pérdidas de la multiplicadora + amortiguamiento + energía almacenada.
- Par: ley de NREL por tramos (conexión a 670 rpm, par óptimo k·ω², transición y potencia constante), con filtro de la
  velocidad y límite de variación de 15 kN·m/s.
- Paso: PI de ganancia programada de NREL, sin acumulación en los topes, con velocidad máxima de 8°/s. Accionamiento ideal.
- Las constantes son las del controlador de referencia de NREL. No se ha podido releer el informe original desde el
  entorno de desarrollo para contrastar el ángulo de programación de ganancia (6,30°).
- Ajuste: Kp, Ki y la ganancia del par multiplican los valores de NREL. Kd es un término añadido sobre la velocidad filtrada;
  NREL no lo usa. Al cambiar Ki el integrador se reajusta para que las palas no salten.
- Protecciones, supuestas: velocidad superior al 120 % de la nominal, viento medio (filtro de 10 s) superior a 25 m/s o error
  medio de orientación superior a 45°. Las palas van a bandera a 8°/s y el generador se desconecta. Quedan enclavadas.
- Parada normal: palas a bandera a 2°/s (supuesto), con el generador conectado hasta la velocidad mínima.
- Parada de emergencia: como una protección, más el freno del eje rápido de NREL (28,1 kN·m en 0,6 s), que sigue puesto hasta
  rearmar. El freno se modela como rozamiento seco; no se calcula su temperatura.

## Torre

Primer modo de flexión en la dirección del viento, reducido a una masa y un muelle con la deformada estática de una carga en
la punta. Rigidez y masa salen de las tablas de NREL; amortiguamiento estructural del 1 %. Resulta una frecuencia de 0,34 Hz,
que las pruebas comprueban en el tiempo. El rotor ve el viento menos la velocidad de la góndola, lo que amortigua la torre.
La base es rígida y no se dibuja la flexión.

## Flexión de la pala y tensión en la torre

- Pala como viga de Euler-Bernoulli empotrada en la raíz, con la masa y las rigideces de NREL (`NRELOffshrBsline5MW_Blade.dat`), en
  60 tramos. La rigidez fuera del plano combina las dos direcciones principales según torsión y paso.
- Vibración: primer modo fuera del plano de cada pala, con la forma y el amortiguamiento de NREL. Masa y rigidez modales salen de sus
  tablas: 0,68 Hz en reposo y 0,73 Hz a 12,1 rpm por el efecto centrífugo. Se integra con el resto del sistema y la velocidad de la
  pala cambia el viento que recibe, lo que amortigua el movimiento.
- La viga recibe la carga aerodinámica, la inercia de ese modo, el efecto centrífugo y la conicidad. De ahí salen momentos, deformación
  y el desplazamiento de la punta de las gráficas. La escena dibuja el modo, a escala real; ambos difieren hasta 0,4 m.
- No incluye peso, flexión en el plano de giro, torsión ni modos superiores. No hay choque de la pala con la torre.
- Deformación unitaria: momento entre rigidez por medio espesor del perfil. La tensión que muestra la lección supone fibra de vidrio de
  40 GPa; NREL no publica el laminado, así que es orientativa.
- Torre: tensión en la base con el momento del muelle equivalente, que incluye su oscilación. No cuenta el peso ni el par del rotor.

## Espectro y fatiga

- Espectro del último minuto, a 10 muestras por segundo y con ventana de Hann. Resolución: 1/60 Hz.
- Ciclos por el método de la lluvia (ASTM E1049; los que no se cierran cuentan la mitad) y regla de Miner. Carga equivalente a un ciclo
  por segundo, con exponente 10 en la pala y 4 en el acero de la torre, valores habituales. No corrige el efecto de la carga media.
- Con un minuto de datos la fatiga depende mucho de los pocos ciclos mayores: sirve para comparar, no para certificar una vida.

## Recorte de empuje

- El paso mínimo sube con el viento medio medido (filtro de 10 s) para que el empuje estacionario no pase de (1 − recorte) veces el máximo.
  Afecta también a la curva de potencia, a la energía anual y a la producción esperada.
- El comparador simula 180 s a 9, 12 y 17 m/s con turbulencia del 14 % y pondera el daño con las horas de 7–10,5, 10,5–14 y 14–25 m/s.
  La energía sale de la curva estacionaria. Todos los recortes usan el mismo viento. A 17 m/s
  ninguno de los comparados llega a actuar, así que ese caso se calcula una vez.

## Mantenimiento

- Teoría de la renovación con vida de Weibull. Tres estrategias: hasta la avería, cambio a edad fija y vigilancia, que convierte una
  fracción de las averías en cambios planificados y aprovecha casi toda la vida.
- Coste de sustituir la multiplicadora: 230.000 €, leído de una gráfica de Carroll, McDonald y McMillan (2016), parques marinos. La vida,
  el desgaste, los días de parada, la detección y el precio de la energía son **supuestos**; la vida, el desgaste, la edad de cambio y la detección se ajustan en pantalla.
- No descuenta el dinero en el tiempo ni incluye el coste de vigilar.

## Energía de un año

- Distribución de Weibull integrada sobre la curva de potencia estacionaria, en intervalos de 0,05 m/s y años de 8.766 h.
- La energía se mide en bornes del generador. Estelas, paradas y cables son un porcentaje que elige el usuario; no se calculan.
- La curva supone viento constante: sin turbulencia, histéresis al volver de una parada por viento ni cambios de densidad.

## Aprendizaje

- Las soluciones de los ejercicios salen de los mismos parámetros que usa el motor. Se admite un 2 % de diferencia, o un 0,2 % en la disponibilidad.
- Los retos se comprueban con las muestras del motor, cada 0,1 s simulados, o con un ensayo aparte.
- El progreso se guarda en `localStorage` o, en claude.ai, en la zona privada de cada persona. Solo se añaden logros, así que unir dos
  equipos no pierde nada.

## Temperaturas, vigilancia y averías

Todo es **supuesto** de este proyecto salvo que se diga otra cosa.

- Dos nodos térmicos, aceite de la multiplicadora y devanados del generador, calentados por las pérdidas calculadas. Se han
  elegido para dar unos 60 °C y 95 °C a plena carga con 20 °C de ambiente y responder en unos diez minutos. La temperatura no
  cambia las resistencias ni la viscosidad.
- Avisos y paradas: aceite 75 y 85 °C; devanados 120 y 140 °C; vibración eficaz de la góndola 0,7 y 1,2 m/s². Aviso de
  velocidad al 110 %, de orientación a 15° y de producción por debajo del 88 % de la curva en medias de un minuto.
- La vigilancia recibe solo medidas, nunca la avería provocada.
- Averías, de una en una: veleta con 25° de más, refrigeración de la multiplicadora o del generador al 15 %, una pala bloqueada
  y pérdida de la red, que abre el interruptor al instante. No se calculan los transitorios eléctricos de esa apertura.

## Orientación

- La góndola gira a 0,3°/s, el valor de NREL, sin aceleración ni consumo de los motores. No se calculan cargas giroscópicas.
- Automática, con valores supuestos: el error se promedia con un filtro de 10 s, los motores arrancan al pasar de 8° y paran al
  bajar de 0,5°. La dirección del viento cambia como mucho 1° por segundo.
- La veleta es ideal: no la perturba el rotor.

En régimen permanente, entre 5 y 25 m/s, la velocidad y la potencia en el eje quedan a menos del 5 % de las obtenidas con
la tabla de ROSCO, y el paso a menos de 0,5°. La potencia eléctrica queda a menos del 5 % desde 8 m/s. Entre 5 y 7 m/s
puede ser hasta un 15 % menor que la de NREL, porque NREL supone un rendimiento constante y aquí baja a carga parcial.

## Multiplicadora: pérdidas

2 % del par transmitido más un rozamiento equivalente al 0,5 % de la potencia nominal, según la tesis de A. Petersson
(Chalmers, 2005) para una máquina de 2 MW. NREL define su ley de par para una multiplicadora ideal: el control descuenta
estas pérdidas, de modo que el rotor ve el mismo par que en la referencia.

## Generador

DFIG de 6 polos a 50 Hz, unido a una red ideal de tensión y frecuencia fijas. El circuito equivalente por fase da las consignas
de corriente para el par y la reactiva pedidos, y el punto estacionario de la curva de potencia. En la simulación se integran
además los flujos del estátor y del rotor en ejes unidos a la tensión de red, con Runge-Kutta 4 a 0,2 ms y la velocidad
constante durante cada paso mecánico de 20 ms. Ambos coinciden a menos del 2 % en régimen permanente, comprobado en las pruebas.

- **Supuesto:** NREL no publica tipo ni parámetros. Impedancias por unidad típicas (dispersión 0,15 + 0,15,
  magnetización 4), 950 V y relación de espiras 0,4.
- **Ajustado:** resistencias de 0,0116 por unidad, cerca del valor típico de 0,01, para que el rendimiento total a
  potencia nominal sea el 94,4 % de NREL. No es, por tanto, una predicción.
- **Pérdidas:** ventilación, cobre, hierro (constante mientras está conectado) y convertidor (caída de los
  semiconductores más resistencia). El balance cierra por debajo de 1 mW.
- **No se representa:** saturación, armónicos, desequilibrios, temperatura ni huecos de tensión. La red no reacciona: ni su
  tensión cambia con la reactiva ni su frecuencia con la potencia.
- Muy cerca del arranque las pérdidas fijas pueden superar a la potencia generada: la entrega neta es negativa.

## Convertidor, bus de continua y conexión

Todos los valores de esta sección son **supuestos** típicos; NREL no los publica.

- **Convertidores:** representados por su tensión media, sin conmutación. El del rotor controla la corriente con un PI
  (600 rad/s), limitado por la tensión del bus. El de red mantiene el bus con otro PI (100 rad/s), con un retardo de 2 ms y
  un máximo de 0,3 por unidad. Trabaja sin reactiva: toda la entrega el estátor.
- **Bus:** 1.500 V y 30 mF, unos 34 kJ. Se integra su balance de energía.
- **Límites:** corriente nominal en el estátor y 1,1 por unidad en el rotor. Si se superan se recorta la reactiva, no la activa.
- **Conexión:** al llegar a 670 rpm el rotor se magnetiza en 1 s con el estátor abierto. El interruptor cierra cuando la
  diferencia de tensión baja del 2 %. Se abre sin corriente por debajo de 650 rpm o tras una protección.
- **Transformador:** 0,95/33 kV, reactancia del 6 %, resistencia del 0,6 % y pérdidas en vacío del 0,1 %. Los 5 MW de NREL se
  miden antes de él, así que a la red llegan unos 4,97 MW. Con el generador desconectado no se cuentan sus pérdidas en vacío.
- **Osciloscopio:** ondas reconstruidas a partir de las corrientes calculadas, con una muestra por milisegundo.

El campo dibujado en el frente del generador es el reparto senoidal ideal de seis polos, girando a 1.000 rpm. Su
velocidad y sentido salen del modelo; la longitud de las flechas es relativa.

## Movimiento en pantalla

El rotor, las palas y la transmisión se dibujan en la posición calculada. A velocidad nominal el generador da casi
20 vueltas por segundo: en pantalla parece ir más despacio o al revés por el muestreo de los fotogramas. Para verlo bien,
usa el tiempo ralentizado.

## Visualización

El corte solo afecta a carcasas, torre y buje. El movimiento del despiece no representa una secuencia de montaje.
