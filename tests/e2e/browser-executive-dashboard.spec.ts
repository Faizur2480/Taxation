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
  process.env.DEMO_USER_PASSWORD = 'DashboardPassword!2026';
  delete process.env.BOOTSTRAP_SECRET;
  delete process.env.ALLOW_SHARED_TEST_BOOTSTRAP;

  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-pw-dashboard-'));
  store = new SqlitePlatformStore(path.join(tmpDir, 'pw-dashboard.db'), path.join(tmpDir, 'vault'));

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

test('Executive Dashboard: authenticated command center, keyboard drawer, RTL, and required viewports', async ({ browser }) => {
  const screenshotDir = path.resolve(process.cwd(), 'artifacts', 'playwright', 'executive-dashboard');
  fs.mkdirSync(screenshotDir, { recursive: true });

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: 'networkidle' });

  await page.locator('#auth-email').fill('superadmin@gccholdings.demo');
  await page.locator('#auth-password').fill('DashboardPassword!2026');
  await page.locator('form:has(#auth-email) button[type="submit"]').click();
  await expect(page.locator('header')).toContainText('GCC Holdings', { timeout: 15_000 });
  await page.goto(`${baseUrl}/#/dashboard`, { waitUntil: 'networkidle' });

  await expect(page.getByRole('heading', { name: 'Finance & Tax Command Center' })).toBeVisible();
  await expect(page.getByText('Tax exposure').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Priority Actions' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Control Health' })).toBeVisible();

  const firstAction = page.locator('tbody tr[role="button"]').first();
  await expect(firstAction).toBeVisible({ timeout: 15_000 });
  await firstAction.focus();
  await page.keyboard.press('Enter');
  const drawer = page.getByRole('dialog');
  await expect(drawer).toBeVisible();
  await expect(drawer).toContainText('Due Date');
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(firstAction).toBeFocused();

  for (const width of [320, 375, 430, 768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${baseUrl}/#/dashboard`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Finance & Tax Command Center' })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 1) {
      const offenders = await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        return Array.from(document.querySelectorAll('*'))
          .map((el) => {
            const r = el.getBoundingClientRect();
            return {
              tag: el.tagName,
              id: el.id,
              cls: typeof el.className === 'string' ? el.className.slice(0, 160) : '',
              text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80),
              left: Math.round(r.left),
              right: Math.round(r.right),
              width: Math.round(r.width),
            };
          })
          .filter((x) => x.width > vw + 1 || x.right > vw + 1 || x.left < -1)
          .slice(0, 20);
      });
      console.log(`OVERFLOW_${width}>>>`, JSON.stringify(offenders, null, 2));
    }
    expect(overflow, `horizontal page overflow at ${width}px`).toBeLessThanOrEqual(1);
    if (width === 375 || width === 1440 || width === 1920) {
      await page.screenshot({ path: path.join(screenshotDir, `dashboard-${width}.png`), fullPage: true });
    }
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${baseUrl}/#/dashboard`, { waitUntil: 'networkidle' });
  await page.locator('button[aria-label="التحويل إلى العربية"]').click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { name: 'مركز القيادة المالية والضريبية' })).toBeVisible();
  await expect(page.locator('tbody tr[role="button"]').first()).toBeVisible();
  await page.screenshot({ path: path.join(screenshotDir, 'dashboard-ar-rtl.png'), fullPage: true });

  await context.close();
});
