import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'single' ? [viteSingleFile()] : [])],
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist', chunkSizeWarningLimit: 1600 },
  // Hay pruebas que simulan minutos de funcionamiento; en GitHub tardan varias veces más que en local.
  test: { testTimeout: 90000, include: ['tests/**/*.test.ts'] },
}));
