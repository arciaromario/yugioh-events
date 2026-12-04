import { configDefaults, defineConfig } from "vitest/config";

// Las pruebas de e2e/ son de Playwright (npm run e2e), no de Vitest.
export default defineConfig({
  test: { exclude: [...configDefaults.exclude, "e2e/**"] },
});
