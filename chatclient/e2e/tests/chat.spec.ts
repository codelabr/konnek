import { test, expect, type Page } from '@playwright/test';

const roomName = process.env.E2E_ROOM_NAME;

/** Opens the configured room, or the first room in the (virtualized) room list. */
async function openRoom(page: Page) {
  await page.goto('/webchat/');
  const rows = page.locator('[data-index]');
  await expect(rows.first()).toBeVisible();
  if (roomName) {
    await page.getByRole('heading', { name: roomName }).first().click();
  } else {
    // Row 0 is a group header; the first room row follows it
    await rows.filter({ has: page.getByRole('heading') }).first().getByRole('heading').first().click();
  }
  await expect(page.getByTestId('message-input')).toBeVisible();
}

async function sendText(page: Page, text: string) {
  const input = page.getByTestId('message-input');
  await input.click();
  await input.pressSequentially(text);
  await input.press('Enter');
}

test.describe('chat', () => {
  test('sends a message and sees it in the room', async ({ page }) => {
    await openRoom(page);
    const text = `e2e message ${Date.now()}`;

    await sendText(page, text);

    await expect(page.locator('[data-message-id]').filter({ hasText: text })).toBeVisible();
  });

  test('a sent message survives a reload (persisted, not only optimistic)', async ({ page }) => {
    await openRoom(page);
    const text = `e2e persisted ${Date.now()}`;
    await sendText(page, text);
    await expect(page.locator('[data-message-id]').filter({ hasText: text })).toBeVisible();

    await page.reload();
    await openRoom(page);

    await expect(page.locator('[data-message-id]').filter({ hasText: text })).toBeVisible();
  });

  test('uploads a file and shows it in the room', async ({ page }) => {
    await openRoom(page);
    const filename = `e2e-${Date.now()}.txt`;

    await page.getByTestId('file-input').setInputFiles({
      name: filename,
      mimeType: 'text/plain',
      buffer: Buffer.from('uploaded by the Konnek E2E tests'),
    });
    // Attachments are sent together with the composer content
    await page.getByTestId('message-input').press('Enter');

    await expect(page.locator('[data-message-id]').filter({ hasText: filename })).toBeVisible({ timeout: 30_000 });
  });

  test('finds a sent message through global search', async ({ page, request }) => {
    await openRoom(page);
    const word = `e2esearch${Date.now()}`;
    await sendText(page, `${word} please find me`);
    await expect(page.locator('[data-message-id]').filter({ hasText: word })).toBeVisible();

    // The Meilisearch indexer runs every 2 s; poll the API (same session cookie) until the hit shows up
    await expect.poll(async () => {
      const response = await request.get(`/api/search?q=${word}&categories=messages`);
      const body = await response.json();
      return body?.messages?.items?.length ?? 0;
    }, { timeout: 30_000 }).toBeGreaterThan(0);
  });
});

test.describe('security', () => {
  test('API rejects requests without a session', async ({ playwright, baseURL }) => {
    // An empty storageState: a new request context otherwise inherits the project's (the logged-in session)
    const anonymous = await playwright.request.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
    const response = await anonymous.get('/api/rooms');
    expect([401, 302]).toContain(response.status());
    await anonymous.dispose();
  });

  test('state-changing requests from another origin are rejected (CSRF)', async ({ request }) => {
    const response = await request.post('/api/rooms/1/pin', { headers: { Origin: 'https://evil.example.com' } });
    expect(response.status()).toBe(403);
  });
});
