import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** Deja junto a la web la licencia de los datos de NREL/ROSCO; las de las bibliotecas las reúne Vite. */
const dataLicense = (): Plugin => ({ name: 'licencia-datos', generateBundle() { this.emitFile({ type: 'asset', fileName: 'licencia-datos.txt', source: readFileSync('data/nrel-5mw/LICENSE-ROSCO.txt') }); } });

export default defineConfig(({ mode }) => ({
  base: './', // rutas relativas: funciona igual en la raíz de un dominio que en una carpeta
  plugins: [react(), ...(mode === 'single' ? [viteSingleFile()] : [dataLicense()])],
  build: { license: mode === 'single' ? false : { fileName: 'licencias.md' }, outDir: mode === 'single' ? 'dist-single' : 'dist', chunkSizeWarningLimit: 1600 },
  // Hay pruebas que simulan minutos de funcionamiento; en GitHub tardan varias veces más que en local.
  test: { testTimeout: 90000, include: ['tests/**/*.test.ts'] },
}));
