import { defineConfig } from "@playwright/test";
const port = Number(process.env.DATAMOCK_TEST_PORT || 8000);
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: "tests",
  outputDir: "../.artifacts/playwright",
  workers: 1,
  use: {
    baseURL,
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH || undefined,
      args: ["--no-sandbox"],
    },
    viewport: { width: 1440, height: 1000 },
  },
  webServer: [
    {
      command: `../.venv/bin/python -m uvicorn backend.app.main:app --app-dir .. --port ${port}`,
      url: baseURL + "/api/v1/health",
      reuseExistingServer: true,
    },
    {
      command: `../.venv/bin/python -m uvicorn backend.tests.private_host:browser_host --factory --app-dir .. --port ${port + 1}`,
      url: `http://127.0.0.1:${port + 1}/api/v1/health`,
      reuseExistingServer: false,
    },
  ],
});
