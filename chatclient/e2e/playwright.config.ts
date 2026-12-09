import { defineConfig, devices } from '@playwright/test';

/**
 * E2E tests run against an already running stack (`docker compose up -d` from the repo root).
 *
 * Required env:
 *   E2E_USERNAME / E2E_PASSWORD   a seed user (e.g. alice and KONNEK_SEED_PASSWORD from .env); the setup
 *                                 creates an "E2E" room if they have none. Never commit real credentials.
 * Optional:
 *   E2E_BASE_URL                  default http://localhost:8088
 *   E2E_ROOM_NAME                 room used by the chat tests (default: the first room in the list)
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:8088',
    // The app is Vietnamese by default; tests use roles, test ids and data, not translated labels
    locale: 'vi-VN',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], storageState: '.auth/user.json' },
      dependencies: ['setup'],
    },
  ],
});
