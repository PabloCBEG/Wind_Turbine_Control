# Laboratorio de aerogenerador

Simulador 3D de ingeniería de un aerogenerador, en el navegador. Turbina de referencia: NREL 5 MW terrestre,
con multiplicadora 97:1 y generador de inducción doblemente alimentado (DFIG).

**Estado: fase 6 de 8.** Modelo 3D completo movido por un simulador: viento, aerodinámica de pala, eje flexible,
multiplicadora con pérdidas, generador DFIG con convertidor, bus de continua, sincronización y potencia reactiva, y control
de par, paso y orientación con ganancias ajustables, arranque, parada normal y de emergencia. Incluye turbulencia, sala de control
con avisos y registro, averías provocables, curva de potencia, balance de energía, osciloscopio, cinco lecciones guiadas y
trece ensayos con exportación a CSV.

Pendiente: resto de lecciones (fase 7), y cargas estructurales, fatiga y temperatura (fase 8).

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
| `src/content` | Catálogo de componentes, lecciones y ensayos |
| `src/ui` | Interfaz, gráficas y enlace con el motor (`lab.ts`) |

Las hipótesis y límites del modelo están en [docs/MODELO.md](docs/MODELO.md).

## Licencia

Código MIT. Datos de NREL/ROSCO, Apache 2.0.
