import { test as setup, expect } from '@playwright/test';

const username = process.env.E2E_USERNAME;
const password = process.env.E2E_PASSWORD;

/**
 * Logs in once through Keycloak and saves the session cookie for the other tests. The chat tests need a room:
 * on a fresh database (CI) the seed user has none, so an "E2E" group room is created for them.
 */
setup('log in through Keycloak', async ({ page }) => {
  if (!username || !password) {
    throw new Error('Set E2E_USERNAME and E2E_PASSWORD (a seed user, e.g. alice) to run the E2E tests');
  }

  await page.goto('/webchat/');
  // BFF login: the app redirects to /api/auth/login and then to the Keycloak login page
  await page.waitForURL(/\/realms\/[^/]+\/protocol\/openid-connect\/auth/, { timeout: 30_000 });
  await page.locator('#username').fill(username);
  await page.locator('#password').fill(password);
  await page.locator('#kc-login').click();

  await page.waitForURL(/\/webchat\//, { timeout: 30_000 });

  // Same session cookie as the page; writes need our own Origin (the backend's CSRF check)
  const rooms = await page.request.get('/api/rooms');
  expect(rooms.ok()).toBeTruthy();
  if ((await rooms.json()).length === 0) {
    const created = await page.request.post('/api/rooms', {
      headers: { Origin: new URL(page.url()).origin },
      data: { name: 'E2E', type: 'GROUP' },
    });
    expect(created.status()).toBe(201);
    await page.reload();
  }

  // The app shell is up once the room list rendered
  await expect(page.locator('[data-index]').first()).toBeVisible({ timeout: 30_000 });
  await page.context().storageState({ path: '.auth/user.json' });
});
