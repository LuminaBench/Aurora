import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  timeout: 30000,
  workers: 2,
  use: {
    baseURL: process.env.TEST_URL || "http://localhost:5190/",
    channel: process.env.BROWSER_CHANNEL || undefined,
    viewport: { width: 1360, height: 850 },
    actionTimeout: 4500,
  },
  webServer: process.env.TEST_URL
    ? undefined
    : {
        command: "npm run dev -- --port 5190",
        url: "http://localhost:5190",
        reuseExistingServer: true,
      },
});
