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
let tenantAId = '';

test.beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.BOOTSTRAP_SECRET = 'playwright-e2e-bootstrap-secret-2026';

  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-pw-e2e-'));
  const dbPath = path.join(tmpDir, 'pw-e2e.db');
  store = new SqlitePlatformStore(dbPath, path.join(tmpDir, 'vault'));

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

  // Bootstrap & register Tenant A and Tenant B
  await fetch(`${baseUrl}/api/v1/e2e/auth/bootstrap`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-bootstrap-secret': process.env.BOOTSTRAP_SECRET },
    body: JSON.stringify({ password: 'StrongTestPassword!2026' }),
  });

  const regA = await fetch(`${baseUrl}/api/v1/e2e/organizations/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tenantCode: 'ALPHA_PW',
      tenantName: 'Alpha Consultancy PW',
      operatingModel: 'CONSULTANCY',
      primaryCountry: 'AE',
      defaultCurrency: 'AED',
      adminName: 'Alpha Admin',
      adminEmail: 'alpha@pw-e2e.test',
      adminPassword: 'AlphaPassword!2026',
    }),
  });
  const regAJson = await regA.json();
  tenantAId = regAJson?.data?.tenant?.id || '';

  await fetch(`${baseUrl}/api/v1/e2e/organizations/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tenantCode: 'BETA_PW',
      tenantName: 'Beta Corporate PW',
      operatingModel: 'SELF_SERVICE_CORPORATE',
      primaryCountry: 'SA',
      defaultCurrency: 'SAR',
      adminName: 'Beta Admin',
      adminEmail: 'beta@pw-e2e.test',
      adminPassword: 'BetaPassword!2026',
    }),
  });
});

test.afterAll(async () => {
  if (server) {
    server.closeAllConnections?.();
    server.close();
  }
  if (store?.db) store.db.close();
  if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('Real Browser Two-Tenant E2E: Auth, Session Restore, Client/Engagement/Billing, and Cross-Tenant Isolation', async ({ browser }) => {
  const screenshotDir = path.resolve(process.cwd(), 'artifacts', 'playwright');
  fs.mkdirSync(screenshotDir, { recursive: true });

  // --- CONTEXT A: Tenant A Administrator ---
  const ctxA = await browser.newContext();
  const pageA = await ctxA.newPage();
  await pageA.goto(baseUrl, { waitUntil: 'networkidle' });

  // Sign in via real AuthGate form
  await pageA.locator('input[type="email"]').first().fill('alpha@pw-e2e.test');
  await pageA.locator('input[type="password"]').first().fill('AlphaPassword!2026');
  await pageA.locator('button[type="submit"]').first().click();

  // Wait for authenticated workspace shell (TopNav select showing Alpha Consultancy PW)
  await expect(pageA.locator('header')).toContainText('Alpha Consultancy PW', { timeout: 15_000 });

  // Navigate to Clients & Onboard a persisted client
  await pageA.goto(`${baseUrl}/#/clients`, { waitUntil: 'networkidle' });
  await pageA.getByRole('button', { name: /Onboard Client/i }).click();
  await pageA.getByPlaceholder('Al Falah Holdings PJSC').fill('Al Noor Holdings PJSC');
  await pageA.getByRole('button', { name: /Create Record/i }).click();
  await expect(pageA.locator('table')).toContainText('Al Noor Holdings PJSC', { timeout: 10_000 });

  // Reload browser & verify HttpOnly cookie session restoration + persisted client
  await pageA.reload({ waitUntil: 'networkidle' });
  await expect(pageA.locator('header')).toContainText('Alpha Consultancy PW', { timeout: 15_000 });
  await expect(pageA.locator('table')).toContainText('Al Noor Holdings PJSC', { timeout: 10_000 });

  // Navigate to Engagements & create an engagement
  await pageA.goto(`${baseUrl}/#/engagements`, { waitUntil: 'networkidle' });
  await pageA.getByRole('button', { name: /New Engagement/i }).click();
  const engForm = pageA.locator('form', { has: pageA.getByPlaceholder('FY2026 UAE VAT & CIT Compliance') });
  await engForm.locator('select').first().selectOption({ index: 1 });
  await engForm.getByPlaceholder('FY2026 UAE VAT & CIT Compliance').fill('FY2026 UAE VAT Mandate');
  await engForm.getByRole('button', { name: /^Create$/i }).click();
  await expect(pageA.locator('table')).toContainText('Al Noor Holdings PJSC', { timeout: 10_000 });

  // Navigate to Billing & generate/issue a consultancy invoice
  await pageA.goto(`${baseUrl}/#/billing`, { waitUntil: 'networkidle' });
  await pageA.getByRole('button', { name: /Create Invoice/i }).click();
  await expect(pageA.locator('table')).toContainText('CINV-', { timeout: 10_000 });
  await pageA.getByRole('button', { name: /Issue & Post GL/i }).first().click();
  await expect(pageA.locator('table')).toContainText('ISSUED', { timeout: 10_000 });

  await pageA.screenshot({ path: path.join(screenshotDir, 'tenant-a-billing.png'), fullPage: true });

  // Logout Tenant A via UserMenu
  await pageA.getByRole('button', { name: /User profile menu/i }).click();
  await pageA.getByRole('menuitem', { name: /Sign Out/i }).click();
  await expect(pageA.locator('input[type="email"]').first()).toBeVisible({ timeout: 10_000 });
  await ctxA.close();

  // --- CONTEXT B: Independent Tenant B Administrator ---
  const ctxB = await browser.newContext();
  const pageB = await ctxB.newPage();
  await pageB.goto(baseUrl, { waitUntil: 'networkidle' });

  await pageB.locator('input[type="email"]').first().fill('beta@pw-e2e.test');
  await pageB.locator('input[type="password"]').first().fill('BetaPassword!2026');
  await pageB.locator('button[type="submit"]').first().click();
  await expect(pageB.locator('header')).toContainText('Beta Corporate PW', { timeout: 15_000 });

  // Verify Tenant A's client is NOT visible in Tenant B
  await pageB.goto(`${baseUrl}/#/clients`, { waitUntil: 'networkidle' });
  await expect(pageB.locator('body')).not.toContainText('Al Noor Holdings PJSC');

  // Verify Tenant A's invoice is NOT visible in Tenant B
  await pageB.goto(`${baseUrl}/#/billing`, { waitUntil: 'networkidle' });
  await expect(pageB.locator('body')).not.toContainText('Al Noor Holdings PJSC');

  // Manipulate x-tenant-id header from Browser B context -> must NOT return Tenant A data
  const spoofStatus = await pageB.evaluate(async (targetTenantId) => {
    const res = await fetch('/api/v1/e2e/organizations/switch', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'x-tenant-id': targetTenantId },
      body: JSON.stringify({ tenantId: targetTenantId }),
    });
    return res.status;
  }, tenantAId);
  expect([401, 403]).toContain(spoofStatus);

  await pageB.screenshot({ path: path.join(screenshotDir, 'tenant-b-isolated.png'), fullPage: true });
  await ctxB.close();
});
