# Laboratorio de aerogenerador

Simulador 3D de ingeniería de un aerogenerador, en el navegador. Turbina de referencia: NREL 5 MW terrestre,
con multiplicadora 97:1 y generador de inducción doblemente alimentado (DFIG).

**Estado: fase 2 de 8.** Modelo 3D completo movido por un simulador: viento, aerodinámica de pala, dinámica del rotor
y control básico de par y paso. Incluye curva de potencia, una lección guiada y dos ensayos con exportación a CSV.

Pendiente: el generador es todavía un par con rendimiento constante (94,4 %). Faltan la flexibilidad de la transmisión,
el modelo electromagnético, la electrónica de potencia, el control de orientación, las cargas estructurales y la sala de control.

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
| `src/content` | Catálogo de componentes, lección y ensayos |
| `src/ui` | Interfaz, gráficas y enlace con el motor (`lab.ts`) |

Las hipótesis y límites del modelo están en [docs/MODELO.md](docs/MODELO.md).

## Licencia

Código MIT. Datos de NREL/ROSCO, Apache 2.0.
