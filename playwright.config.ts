import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end tests run against the STATIC EXPORT (`pnpm build` first), served locally by
 * scripts/serve-static.ts. They are a local check; CI does not install browsers (free-minute budget).
 *
 * Set PW_CHROMIUM_PATH to use an already-installed Chromium instead of downloading browsers.
 */
const executablePath = process.env.PW_CHROMIUM_PATH

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'off',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: executablePath ? { executablePath, args: ['--no-sandbox'] } : {},
      },
    },
  ],
  webServer: {
    command: 'node scripts/serve-static.ts out 4173',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
})
