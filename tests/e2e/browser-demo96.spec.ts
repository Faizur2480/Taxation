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
const savedDemoFlag = process.env.ENABLE_DEMO_LOGIN;

test.beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.ENABLE_DEMO_LOGIN = 'true';

  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-pw-demo96-'));
  store = new SqlitePlatformStore(path.join(tmpDir, 'pw-demo96.db'), path.join(tmpDir, 'vault'));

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
  if (savedDemoFlag === undefined) delete process.env.ENABLE_DEMO_LOGIN;
  else process.env.ENABLE_DEMO_LOGIN = savedDemoFlag;
  if (server) {
    server.closeAllConnections?.();
    server.close();
  }
  if (store?.db) store.db.close();
  if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('96-Persona One-Click Activation, Country Switching, and Live Sidebar Module Segregation', async ({ page }) => {
  await page.goto(baseUrl, { waitUntil: 'networkidle' });

  // 1. Verify 96-persona control panel is visible on login page with 6 countries and 16 cards for AE
  await expect(page.getByTestId('demo-96-control-panel')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('[data-testid^="demo-persona-"]')).toHaveCount(16);

  // 2. Click 1-click persona: UAE Platform Super Admin (demo-ae-super_admin)
  await page.getByTestId('demo-persona-demo-ae-super_admin').click();
  await expect(page.getByTestId('demo-session-badge')).toBeVisible({ timeout: 15_000 });

  // Verify Super Admin module segregation in Sidebar: sees Access & Security + Regulatory Hub, does NOT see Accounting or Billing
  const sidebarNav = page.getByRole('navigation', { name: 'Main Navigation' });
  await expect(sidebarNav).toContainText('Access & Security', { timeout: 10_000 });
  await expect(sidebarNav).toContainText('Regulatory Hub');
  await expect(sidebarNav).not.toContainText('Accounting');
  await expect(sidebarNav).not.toContainText('Billing');

  // 3. Open 96-persona switcher from authenticated shell, switch to Saudi Arabia (SA) Accountant
  await page.getByTestId('demo-session-badge').click();
  await expect(page.getByTestId('demo-96-control-panel')).toBeVisible({ timeout: 10_000 });
  await page.getByTestId('demo-country-SA').click();
  await page.getByTestId('demo-persona-demo-sa-accountant').click();

  // Verify Accountant module segregation: sees Accounting & Journals & Transactions, does NOT see Access & Security or Billing
  await expect(sidebarNav).toContainText('Accounting', { timeout: 10_000 });
  await expect(sidebarNav).toContainText('Journals');
  await expect(sidebarNav).not.toContainText('Access & Security');
  await expect(sidebarNav).not.toContainText('Billing');

  // 4. Switch to Kuwait Client User (demo-kw-client_user) -> routed to scoped Client Portal
  await page.getByTestId('demo-session-badge').click();
  await page.getByTestId('demo-country-KW').click();
  await page.getByTestId('demo-persona-demo-kw-client_user').click();
  await expect(page.locator('main')).toContainText(/Client/i, { timeout: 10_000 });
});
