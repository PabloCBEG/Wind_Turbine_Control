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

## Cinemática

La velocidad del rotor, el paso y la orientación los fija el usuario. No hay inercia, par ni límite de velocidad de los
accionamientos. A velocidad nominal el generador gira casi 20 vueltas por segundo: en pantalla parece ir más despacio o al
revés por el muestreo de los fotogramas. Para verlo bien, usa el tiempo ralentizado.

## Visualización

El corte solo afecta a carcasas, torre y buje. El movimiento del despiece no representa una secuencia de montaje.
