# Datos de la turbina de referencia NREL 5 MW

Ficheros copiados sin modificar del paquete [ROSCO 2.10.6](https://pypi.org/project/rosco/2.10.6/)
(`Examples/Test_Cases/NREL-5MW` y `Examples/Tune_Cases/NREL5MW.yaml`), licencia Apache 2.0 (`LICENSE-ROSCO.txt`).

`npm run datos` los convierte en `src/model/nrel5mw.json`, que es lo que usa la aplicación.
La conversión no altera valores: selecciona columnas y remuestrea el contorno de los perfiles.

La tabla `Cp_Ct_Cq` no la usa la aplicación: se convierte en `tests/rosco-cp.json` como referencia independiente.
