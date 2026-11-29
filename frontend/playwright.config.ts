import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  outputDir: "../.artifacts/playwright",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:8000",
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH || undefined,
      args: ["--no-sandbox"],
    },
    viewport: { width: 1440, height: 1000 },
  },
  webServer: {
    command:
      "../.venv/bin/python -m uvicorn backend.app.main:app --app-dir .. --port 8000",
    url: "http://127.0.0.1:8000/api/v1/health",
    reuseExistingServer: true,
  },
});
