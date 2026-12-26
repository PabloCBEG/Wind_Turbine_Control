import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e', timeout: 120_000, workers: process.env.CI ? 1 : 2, fullyParallel: true, reporter: 'list',
  // Sin GPU, el dibujo por software en GitHub baja a unos 3 fotogramas por segundo: una prueba a la vez y más margen.
  expect: { timeout: 20_000 },
  use: {
    screenshot: 'only-on-failure',
    baseURL: 'http://localhost:4173', viewport: { width: 1360, height: 820 },
    // Sin GPU en integración continua: WebGL por software.
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: { command: 'npm run preview -- --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: true },
});
