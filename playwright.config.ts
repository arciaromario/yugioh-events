import { defineConfig, devices } from "@playwright/test";

/**
 * Pruebas de punta a punta (e2e/) contra Supabase local y `next dev`.
 * Arranca la app sola si no está ya en el puerto 3100. Ver e2e/global-setup.ts.
 */
const PORT = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  // Comparten la base de datos local: una prueba detrás de otra.
  workers: 1,
  fullyParallel: false,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices["Pixel 7"],
    locale: "es-ES",
    trace: "off",
    // Para usar un Chromium ya instalado (p. ej. en la nube): E2E_CHROMIUM=/ruta/al/chrome.
    launchOptions: process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : {},
  },
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
