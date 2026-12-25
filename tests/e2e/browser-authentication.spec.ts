import { test, expect } from '@playwright/test';
import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import express from 'express';
import { SqlitePlatformStore } from '../../apps/api/src/persistence/SqlitePlatformStore';
import { createE2ERouter } from '../../apps/api/src/modules/e2e/e2e.router';

let server: http.Server;
let baseUrl = '';
let tmpDir = '';
let store: SqlitePlatformStore;

test.beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.DEMO_USER_PASSWORD = 'AuthPassword!2026';
  delete process.env.BOOTSTRAP_SECRET;
  delete process.env.ALLOW_SHARED_TEST_BOOTSTRAP;

  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-pw-auth-'));
  store = new SqlitePlatformStore(path.join(tmpDir, 'pw-auth.db'), path.join(tmpDir, 'vault'));

  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use('/api/v1/e2e', createE2ERouter(store));

  const distPath = path.resolve(process.cwd(), 'dist');
  app.use(express.static(distPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.resolve(distPath, 'index.html'));
  });

  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

test.afterAll(async () => {
  if (server) {
    server.closeAllConnections?.();
    server.close();
  }
  if (store?.db) store.db.close();
  if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Authentication: credential sign-in, cookie session restore, sign-out, and responsive RTL login', async ({ browser }) => {
  const screenshotDir = path.resolve(process.cwd(), 'artifacts', 'playwright', 'authentication');
  fs.mkdirSync(screenshotDir, { recursive: true });

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: 'networkidle' });

  await expect(page.locator('#auth-email')).toBeVisible();
  await expect(page.locator('#auth-password')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sign in to your workspace' })).toBeVisible();

  await page.locator('#auth-email').fill('superadmin@gccholdings.demo');
  await page.locator('#auth-password').fill('WrongPassword!2026');
  await page.locator('form:has(#auth-email) button[type="submit"]').click();
  await expect(page.getByRole('alert')).toContainText('Invalid email or password');

  await page.locator('#auth-password').fill('AuthPassword!2026');
  await page.locator('form:has(#auth-email) button[type="submit"]').click();
  await expect(page.locator('header')).toContainText('GCC Holdings', { timeout: 15_000 });
  await expect(page.getByRole('heading', { name: 'Finance & Tax Command Center' })).toBeVisible();

  const restoredPage = await context.newPage();
  await restoredPage.goto(baseUrl, { waitUntil: 'networkidle' });
  await expect(restoredPage.locator('header')).toContainText('GCC Holdings', { timeout: 15_000 });
  await expect(restoredPage.getByRole('heading', { name: 'Finance & Tax Command Center' })).toBeVisible();

  await restoredPage.locator('button[aria-label="User profile menu"]').click();
  await restoredPage.getByRole('menuitem', { name: 'Sign Out' }).click();
  await expect(restoredPage.locator('#auth-email')).toBeVisible({ timeout: 15_000 });
  await expect(restoredPage.getByRole('heading', { name: 'Sign in to your workspace' })).toBeVisible();
  await restoredPage.screenshot({ path: path.join(screenshotDir, 'signed-out-en.png'), fullPage: true });

  for (const width of [320, 375, 768, 1024, 1440]) {
    await restoredPage.setViewportSize({ width, height: 900 });
    await restoredPage.goto(baseUrl, { waitUntil: 'networkidle' });
    await expect(restoredPage.locator('#auth-email')).toBeVisible();
    const overflow = await restoredPage.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `auth page horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);
    if (width === 375 || width === 1440) {
      await restoredPage.screenshot({ path: path.join(screenshotDir, `signed-out-${width}.png`), fullPage: true });
    }
  }

  await restoredPage.setViewportSize({ width: 1440, height: 900 });
  await restoredPage.goto(baseUrl, { waitUntil: 'networkidle' });
  await restoredPage.getByRole('button', { name: 'العربية', exact: true }).click();
  await expect(restoredPage.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(restoredPage.getByRole('heading', { name: 'تسجيل الدخول الآمن' })).toBeVisible();
  await restoredPage.screenshot({ path: path.join(screenshotDir, 'signed-out-ar-rtl.png'), fullPage: true });

  await context.close();
});
