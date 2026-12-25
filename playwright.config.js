import { defineConfig, devices } from '@playwright/test';

// Starts the demo build with its own temporary database, so a test run never
// touches real data. Run "npx playwright install chromium" once beforehand.
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  use: {
    baseURL: 'http://localhost:4100',
    timezoneId: 'Asia/Kolkata',
    trace: 'retain-on-failure',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm run demo',
    url: 'http://localhost:4100/api/health',
    env: { PORT: '4100' },
    timeout: 180_000,
  },
});
