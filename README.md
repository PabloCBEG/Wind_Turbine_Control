# Laboratorio de aerogenerador

Simulador 3D de ingeniería de un aerogenerador, en el navegador. Turbina de referencia: NREL 5 MW terrestre,
con multiplicadora 97:1 y generador de inducción doblemente alimentado (DFIG).

**Web:** <https://pablocbeg.github.io/Wind_Turbine_Control/>. Se actualiza sola con cada cambio en `main` que pase las pruebas.
El progreso de cada persona se guarda en su navegador; el laboratorio no lo envía a ningún servidor.

**Estado: fase 8 de 8.** Modelo 3D completo movido por un simulador: viento, aerodinámica de pala, eje flexible,
multiplicadora con pérdidas, generador DFIG con convertidor, bus de continua, sincronización y potencia reactiva, y control
de par, paso y orientación con ganancias ajustables, arranque, parada normal y de emergencia. Incluye turbulencia, sala de control
con avisos y registro, averías provocables, curva de potencia, balance de energía, osciloscopio, catorce ensayos con
exportación a CSV y energía anual de un emplazamiento. La parte de aprendizaje tiene once lecciones, veintidós ejercicios con
datos al azar, seis retos que comprueba la propia simulación y una evaluación, con el progreso guardado.

El panel Vida reúne la vibración de palas y torre con su espectro, la fatiga, el recorte de empuje que cambia energía por carga
y la comparación de estrategias de mantenimiento.

Fuera del alcance: estelas entre turbinas, huecos de tensión, torsión de pala, modos de vibración superiores y oleaje.

## Uso

```bash
npm install
npm run dev        # desarrollo
npm run build      # versión estática en dist/
npm test           # física, control, cinemática, dimensiones y catálogo
npm run build && npm run e2e   # pruebas en navegador (Chromium de Playwright)
npm run datos      # regenera src/model/nrel5mw.json desde data/
```

## Organización

| Carpeta | Contenido |
|---|---|
| `data/nrel-5mw` | Ficheros originales de NREL, tomados de ROSCO (Apache 2.0) |
| `src/model` | Ficha de la turbina: única fuente de parámetros, en SI |
| `src/engine` | Cálculo puro, sin React ni Three.js: aerodinámica, control, simulación y ensayos. Corre en un Web Worker |
| `src/scene` | Geometría y escena 3D |
| `src/content` | Catálogo de componentes, lecciones, ejercicios, retos y ensayos |
| `src/ui` | Interfaz, gráficas y enlace con el motor (`lab.ts`) |

Las hipótesis y límites del modelo están en [docs/MODELO.md](docs/MODELO.md).

## Licencia

Código MIT. Datos de NREL/ROSCO, Apache 2.0. La web incluye las licencias de las bibliotecas en `licencias.md` y la de los datos en
`licencia-datos.txt`.
