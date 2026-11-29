import { defineConfig, devices } from '@playwright/test';

// Pruebas E2E contra el entorno local (backend en :8000 y `astro dev` en :4321 ya levantados).
// Los resultados, capturas y videos se guardan fuera del repositorio.
const OUTPUT = process.env.PLAYWRIGHT_OUTPUT_DIR ?? '../../techzone-notas/playwright';

export default defineConfig({
  testDir: './e2e',
  outputDir: `${OUTPUT}/test-results`,
  reporter: [['list'], ['html', { outputFolder: `${OUTPUT}/playwright-report`, open: 'never' }]],
  fullyParallel: false,
  workers: 1,
  timeout: 45_000,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:4321',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'movil', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } },
  ],
});
