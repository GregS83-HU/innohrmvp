import { defineConfig } from '@playwright/test'

/**
 * Browser checks (Playwright). Separate from the Vitest unit/API tests.
 *
 *   npm run test:mobile
 *
 * Runs against E2E_BASE_URL (default: the local dev server, started
 * automatically if it isn't already running). Signed-in pages need
 * E2E_EMAIL, E2E_PASSWORD and E2E_SLUG for a company admin test account;
 * without them only the public pages are checked.
 */
const baseURL = process.env.E2E_BASE_URL || 'http://localhost:3000'
const isLocal = baseURL.startsWith('http://localhost')

export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL,
    // An iPhone-sized phone: 375 × 812, touch screen.
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    locale: 'hu-HU',
  },
  webServer: isLocal
    ? {
        command: 'npm run dev',
        url: baseURL,
        reuseExistingServer: true,
        timeout: 180_000,
      }
    : undefined,
})
