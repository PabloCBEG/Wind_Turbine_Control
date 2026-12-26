# Laboratorio de aerogenerador

Simulador 3D de ingeniería de un aerogenerador, en el navegador. Turbina de referencia: NREL 5 MW terrestre,
con multiplicadora 97:1 y generador de inducción doblemente alimentado (DFIG).

**Estado: fase 1 de 8.** Modelo 3D completo y explorable, con movimiento impuesto por el usuario.
Todavía no hay viento, fuerzas, potencia, control ni electricidad.

## Uso

```bash
npm install
npm run dev        # desarrollo
npm run build      # versión estática en dist/
npm test           # cinemática, dimensiones y catálogo
npm run build && npm run e2e   # pruebas en navegador (Chromium de Playwright)
npm run datos      # regenera src/model/nrel5mw.json desde data/
```

## Organización

| Carpeta | Contenido |
|---|---|
| `data/nrel-5mw` | Ficheros originales de NREL, tomados de ROSCO (Apache 2.0) |
| `src/model` | Ficha de la turbina: única fuente de parámetros, en SI |
| `src/engine` | Cálculo puro, sin React ni Three.js. Hoy, cinemática |
| `src/scene` | Geometría y escena 3D |
| `src/content` | Catálogo de componentes y textos |
| `src/ui` | Interfaz y estado de visualización |

Las hipótesis y límites del modelo están en [docs/MODELO.md](docs/MODELO.md).

## Licencia

Código MIT. Datos de NREL/ROSCO, Apache 2.0.
