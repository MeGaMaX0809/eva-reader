import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  use: {
    ...devices["Desktop Chrome"],
    // Usa el Chrome instalado: es el navegador que incluye el traductor.
    channel: "chrome",
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  // Requiere haber ejecutado antes `pnpm build`.
  webServer: { command: `pnpm exec next start -p ${PORT}`, port: PORT, reuseExistingServer: false },
});
