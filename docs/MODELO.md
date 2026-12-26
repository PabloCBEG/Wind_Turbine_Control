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
- **No hay turbulencia, sombra de torre ni estelas de otras turbinas.**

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
son aproximadas. Con desalineación no se corrige la estela oblicua; por eso el control llega solo a ±60°, y a partir de
unos 30° el resultado es orientativo.

## Dinámica y control

- Tren de potencia rígido: J·dω/dt = Q_aero − N·Q_gen, con J = 43,7·10⁶ kg·m² referida al eje lento.
- Runge-Kutta 4 con paso de 20 ms. Con la mitad de paso, el pico de velocidad cambia menos del 0,1 %.
- Balance comprobado: energía captada = energía al generador + variación de energía de giro.
- Par: ley de NREL por tramos (conexión a 670 rpm, par óptimo k·ω², transición y potencia constante), con filtro de la
  velocidad y límite de variación de 15 kN·m/s.
- Paso: PI de ganancia programada de NREL, sin acumulación en los topes, con velocidad máxima de 8°/s. Accionamiento ideal.
- Las constantes son las del controlador de referencia de NREL. No se ha podido releer el informe original desde el
  entorno de desarrollo para contrastar el ángulo de programación de ganancia (6,30°).
- Protecciones, supuestas: velocidad superior al 120 % de la nominal o viento medio (filtro de 10 s) superior a 25 m/s.
  Las palas van a bandera y el generador se desconecta.
- Generador: par ideal con rendimiento constante del 94,4 %. Se sustituirá en la fase 3.

En régimen permanente, entre 5 y 25 m/s, potencia y velocidad quedan a menos del 5 % de las obtenidas con la tabla de
ROSCO, y el paso a menos de 0,5°.

## Movimiento en pantalla

El rotor, las palas y la transmisión se dibujan en la posición calculada. A velocidad nominal el generador da casi
20 vueltas por segundo: en pantalla parece ir más despacio o al revés por el muestreo de los fotogramas. Para verlo bien,
usa el tiempo ralentizado.

## Visualización

El corte solo afecta a carcasas, torre y buje. El movimiento del despiece no representa una secuencia de montaje.
