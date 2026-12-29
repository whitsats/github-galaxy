import { defineConfig } from '@playwright/test'

// Start the local app with npm run dev before running npx playwright test.
export default defineConfig({
  testDir: './tests',
  testMatch: '**/e2e.spec.ts',
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 12_000 },
  use: {
    baseURL: process.env.PREVIEW_URL || 'http://localhost:5173/',
    actionTimeout: 15_000,
    browserName: 'chromium',
    channel: 'chrome',
    headless: true,
    viewport: { width: 1366, height: 768 },
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
})
