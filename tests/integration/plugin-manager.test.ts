import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import express from 'express';
import { SqlitePlatformStore } from '../../apps/api/src/persistence/SqlitePlatformStore';
import { createE2ERouter } from '../../apps/api/src/modules/e2e/e2e.router';
import {
  computeWebhookSignature,
  PluginSandboxExecutor,
} from '../../packages/enterprise-integrations/src/index';

interface TestResult {
  id: string;
  name: string;
  ok: boolean;
  detail?: string;
}

export async function runPluginManagerTests(): Promise<{
  passed: number;
  failed: number;
  results: TestResult[];
}> {
  const results: TestResult[] = [];
  const check = (id: string, name: string, cond: boolean, detail?: string) => {
    results.push({ id, name, ok: cond, detail });
    if (cond) {
      console.log(`  ✅ ${id}: ${name}`);
    } else {
      console.error(`  ❌ ${id}: ${name}${detail ? ` — ${detail}` : ''}`);
    }
  };

  console.log('\n================================================================');
  console.log('🔌 PLUGIN MANAGER COMMERCIAL-READINESS INTEGRATION TESTS');
  console.log('================================================================\n');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'plugin-mgr-test-'));
  const dbPath = path.join(tmpDir, 'platform.db');
  const vaultPath = path.join(tmpDir, 'vault');

  const prevEnv = {
    VAULT_ENCRYPTION_KEY: process.env.VAULT_ENCRYPTION_KEY,
    BOOTSTRAP_SECRET: process.env.BOOTSTRAP_SECRET,
    BOOTSTRAP_ALLOW_SUPER_ADMIN: process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN,
    ENABLE_DEMO_LOGIN: process.env.ENABLE_DEMO_LOGIN,
    NODE_ENV: process.env.NODE_ENV,
  };

  const encryptionKey = crypto.randomBytes(32).toString('hex');
  const bootstrapSecret = `bs_${crypto.randomBytes(16).toString('hex')}`;
  process.env.VAULT_ENCRYPTION_KEY = encryptionKey;
  process.env.BOOTSTRAP_SECRET = bootstrapSecret;
  process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = 'true';
  process.env.ENABLE_DEMO_LOGIN = 'true';
  process.env.NODE_ENV = 'test';

  const store = new SqlitePlatformStore(dbPath, vaultPath);
  const app = express();
  app.use(
    express.json({
      limit: '10mb',
      verify: (req: any, _res, buf) => {
        if (buf && buf.length > 0) req.rawBody = buf.toString('utf8');
      },
    })
  );
  app.use('/api/v1/e2e', createE2ERouter(store));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1/e2e`;

  const api = async (
    method: string,
    urlPath: string,
    opts: { token?: string; body?: any; rawBody?: string; headers?: Record<string, string> } = {}
  ) => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    };
    if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers,
      body: opts.rawBody !== undefined ? opts.rawBody : opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { status: res.status, json, text };
  };

  try {
    // 1. Bootstrap admin session & login
    const adminPass = `PlugAdmin!${crypto.randomBytes(6).toString('hex')}9`;
    await api('POST', '/auth/bootstrap', {
      body: { password: adminPass },
      headers: { 'x-bootstrap-secret': bootstrapSecret },
    });
    const loginRes = await api('POST', '/auth/login', {
      body: { email: 'superadmin@gccholdings.demo', password: adminPass },
    });
    const adminToken = loginRes.json?.data?.accessToken as string;
    const tenantId = loginRes.json?.data?.user?.tenantId as string;
    check('PM-01', 'Bootstrap admin authenticated with tenant context', loginRes.status === 200 && Boolean(adminToken && tenantId));

    // 2. Sandbox executor AR-3 enforcement & timeout containment
    const badDbExecutor = new PluginSandboxExecutor('plg-test', '1.0.0', async () => 'should-not-run');
    const ar3Denied = await badDbExecutor.executeInSandbox(
      { tenantId, correlationId: 'c1', grantedCapabilities: ['erp.journals.write'], directDatabaseAccess: true as any },
      'erp.journals.write',
      {}
    );
    check('PM-02', 'SandboxExecutor blocks directDatabaseAccess=true (AR-3)', !ar3Denied.ok && ar3Denied.error === 'AR3_DIRECT_DB_ACCESS_FORBIDDEN');

    const timeoutExecutor = new PluginSandboxExecutor(
      'plg-slow',
      '1.0.0',
      async () => new Promise((r) => setTimeout(() => r('late'), 250)),
      30
    );
    const timedOut = await timeoutExecutor.executeInSandbox(
      { tenantId, correlationId: 'c2', grantedCapabilities: ['erp.journals.write'], directDatabaseAccess: false },
      'erp.journals.write',
      {}
    );
    check('PM-03', 'SandboxExecutor enforces timeout on hung handlers', !timedOut.ok && Boolean(timedOut.error?.includes('PLUGIN_SANDBOX_TIMEOUT')));

    // 3. Catalogue list & filtering
    const catRes = await api('GET', '/integrations/plugins?category=ERP', { token: adminToken });
    check(
      'PM-04',
      'Catalogue listing filters by category and returns GCC-wide summary',
      catRes.status === 200 &&
        Array.isArray(catRes.json?.data?.plugins) &&
        catRes.json.data.plugins.length === 3 &&
        catRes.json.data.summary.totalCatalogue >= 12
    );

    // 4. Install SAP connector (unconfigured) & verify activation gate blocks incomplete config
    const installSap = await api('POST', '/integrations/plugins/plg-sap-s4hana/install', {
      token: adminToken,
      body: { config: {} },
    });
    check('PM-05', 'Install SAP connector in CONFIGURED state', installSap.status === 201 && installSap.json?.data?.status === 'CONFIGURED');

    const prematureActivate = await api('POST', '/integrations/plugins/plg-sap-s4hana/status', {
      token: adminToken,
      body: { status: 'ACTIVE' },
    });
    check(
      'PM-06',
      'Activation gate blocks activating connector with missing required config',
      prematureActivate.status === 400 && prematureActivate.json?.error?.code === 'CONFIGURATION_INCOMPLETE'
    );

    // 5. SSRF URL validation & Tax-ID format validation
    const ssrfRes = await api('PATCH', '/integrations/plugins/plg-sap-s4hana/config', {
      token: adminToken,
      body: { config: { endpointUrl: 'http://127.0.0.1:8080/internal', companyCode: '1000', syncMode: 'SANDBOX_SAMPLE' } },
    });
    check('PM-07', 'Config validation blocks loopback/private SSRF URLs', ssrfRes.status === 400 && ssrfRes.json?.error?.code === 'INVALID_PLUGIN_CONFIG');

    await api('POST', '/integrations/plugins/plg-uae-fta-einvoice/install', { token: adminToken, body: { config: {} } });
    const badTrn = await api('PATCH', '/integrations/plugins/plg-uae-fta-einvoice/config', {
      token: adminToken,
      body: { config: { trn: '12345' } },
    });
    check('PM-08', 'Config validation enforces 15-digit UAE TRN format', badTrn.status === 400);

    // 6. Valid config, health check persistence, activation
    const validCfg = await api('PATCH', '/integrations/plugins/plg-sap-s4hana/config', {
      token: adminToken,
      body: { config: { endpointUrl: 'https://sap.customer.example.com/odata', companyCode: '1000', syncMode: 'SANDBOX_SAMPLE' } },
    });
    check('PM-09', 'Save valid SAP configuration', validCfg.status === 200);

    const healthRes = await api('POST', '/integrations/plugins/plg-sap-s4hana/test-connection', { token: adminToken });
    check('PM-10', 'Health check passes and persists HEALTHY status', healthRes.status === 200 && healthRes.json?.data?.healthStatus === 'HEALTHY');

    const activateRes = await api('POST', '/integrations/plugins/plg-sap-s4hana/status', {
      token: adminToken,
      body: { status: 'ACTIVE' },
    });
    check('PM-11', 'Configured connector transitions to ACTIVE', activateRes.status === 200 && activateRes.json?.data?.status === 'ACTIVE');

    // 7. Sandboxed sync with idempotency dedup & explicit validation rejection reporting
    const syncRes1 = await api('POST', '/integrations/plugins/plg-sap-s4hana/sync', {
      token: adminToken,
      body: {
        jurisdiction: 'AE',
        idempotencyKey: 'batch-idem-001',
        payloads: [
          {
            externalSystem: 'SAP_S4HANA',
            sourceTransactionId: 'SAP-INV-100',
            vendorName: 'Valid Vendor Ltd',
            vendorCountryCode: 'GB',
            grossAmount: 50000,
            documentCurrency: 'AED',
            lineItemDescription: 'Cross-border technical consulting',
            isIntercompanyPosting: false,
          },
          {
            externalSystem: 'SAP_S4HANA',
            sourceTransactionId: 'SAP-INV-BAD',
            vendorName: 'Bad Vendor Ltd',
            vendorCountryCode: 'INVALID',
            grossAmount: -100,
            documentCurrency: 'AED',
            lineItemDescription: '',
            isIntercompanyPosting: false,
          },
        ],
      },
    });
    check(
      'PM-12',
      'Sync runs in sandbox, validates good records, and reports rejected records explicitly',
      syncRes1.status === 201 &&
        syncRes1.json?.data?.recordsValidated === 1 &&
        syncRes1.json?.data?.recordsRejected === 1 &&
        syncRes1.json?.data?.validationErrors?.length === 1 &&
        syncRes1.json?.data?.status === 'COMPLETED_WITH_ERRORS'
    );

    const syncResDup = await api('POST', '/integrations/plugins/plg-sap-s4hana/sync', {
      token: adminToken,
      body: { jurisdiction: 'AE', idempotencyKey: 'batch-idem-001' },
    });
    check(
      'PM-13',
      'Duplicate idempotencyKey deduplicates and returns prior sync log',
      syncResDup.status === 200 &&
        syncResDup.json?.data?.deduplicated === true &&
        syncResDup.json?.data?.syncId === syncRes1.json?.data?.syncId
    );

    // 8. Sync log detail inspection
    const detailRes = await api('GET', `/integrations/sync-logs/${syncRes1.json?.data?.syncId}`, { token: adminToken });
    check('PM-14', 'Single sync log detail returns full summary & correlationId', detailRes.status === 200 && Boolean(detailRes.json?.data?.log?.correlationId));

    // 9. Signed Webhook connector: encrypted secret rotation + HMAC-SHA256 verification
    await api('POST', '/integrations/plugins/plg-custom-webhook/install', { token: adminToken, body: { config: {} } });
    const rotateRes = await api('POST', '/integrations/plugins/plg-custom-webhook/rotate-secret', {
      token: adminToken,
      body: {},
    });
    const signingSecret = rotateRes.json?.data?.signingSecret as string;
    check(
      'PM-15',
      'Secret rotation generates strong secret, shows once, and returns masked fingerprint',
      rotateRes.status === 200 &&
        typeof signingSecret === 'string' &&
        signingSecret.startsWith('whsec_') &&
        Boolean(rotateRes.json?.data?.webhookSecretFingerprint?.startsWith('••••'))
    );

    await api('POST', '/integrations/plugins/plg-custom-webhook/status', { token: adminToken, body: { status: 'ACTIVE' } });

    const webhookPayload = JSON.stringify({
      jurisdiction: 'SA',
      payloads: [
        {
          externalSystem: 'CUSTOM_REST_WEBHOOK',
          sourceTransactionId: 'WH-INV-900',
          vendorName: 'Cloud Infra Corp',
          vendorCountryCode: 'US',
          grossAmount: 75000,
          documentCurrency: 'SAR',
          lineItemDescription: 'Software license royalty fee',
          isIntercompanyPosting: false,
        },
      ],
    });
    const nowTs = String(Math.floor(Date.now() / 1000));
    const validSig = computeWebhookSignature(webhookPayload, nowTs, signingSecret);

    // Bad signature rejected
    const badSigRes = await api('POST', `/integrations/webhooks/${tenantId}/plg-custom-webhook`, {
      rawBody: webhookPayload,
      headers: {
        'x-webhook-timestamp': nowTs,
        'x-webhook-signature': 'sha256=deadbeef',
        'x-webhook-delivery-id': 'deliv-bad',
      },
    });
    check('PM-16', 'Webhook receiver rejects invalid HMAC-SHA256 signature (401)', badSigRes.status === 401 && badSigRes.json?.error?.code === 'INVALID_WEBHOOK_SIGNATURE');

    // Stale timestamp rejected
    const staleTs = String(Math.floor(Date.now() / 1000) - 600);
    const staleSig = computeWebhookSignature(webhookPayload, staleTs, signingSecret);
    const staleRes = await api('POST', `/integrations/webhooks/${tenantId}/plg-custom-webhook`, {
      rawBody: webhookPayload,
      headers: {
        'x-webhook-timestamp': staleTs,
        'x-webhook-signature': staleSig,
        'x-webhook-delivery-id': 'deliv-stale',
      },
    });
    check('PM-17', 'Webhook receiver rejects expired timestamp outside replay window (401)', staleRes.status === 401 && staleRes.json?.error?.code === 'WEBHOOK_TIMESTAMP_EXPIRED');

    // Valid signed webhook accepted
    const goodWhRes = await api('POST', `/integrations/webhooks/${tenantId}/plg-custom-webhook`, {
      rawBody: webhookPayload,
      headers: {
        'x-webhook-timestamp': nowTs,
        'x-webhook-signature': validSig,
        'x-webhook-delivery-id': 'deliv-ok-001',
      },
    });
    check('PM-18', 'Webhook receiver accepts valid HMAC-SHA256 signed delivery (202)', goodWhRes.status === 202 && goodWhRes.json?.data?.mode === 'WEBHOOK_HMAC');

    // Duplicate delivery ID deduplicated
    const dupWhRes = await api('POST', `/integrations/webhooks/${tenantId}/plg-custom-webhook`, {
      rawBody: webhookPayload,
      headers: {
        'x-webhook-timestamp': nowTs,
        'x-webhook-signature': validSig,
        'x-webhook-delivery-id': 'deliv-ok-001',
      },
    });
    check('PM-19', 'Webhook receiver deduplicates repeated delivery ID', dupWhRes.status === 200 && dupWhRes.json?.data?.deduplicated === true);

    // 10. Uninstall preserves immutable sync logs
    const delRes = await api('DELETE', '/integrations/plugins/plg-sap-s4hana', { token: adminToken });
    const logsAfterDel = await api('GET', '/integrations/sync-logs?pluginId=plg-sap-s4hana', { token: adminToken });
    check(
      'PM-20',
      'Uninstall removes plugin config while preserving immutable sync audit logs',
      delRes.status === 200 && logsAfterDel.status === 200 && logsAfterDel.json?.data?.logs?.length >= 1
    );

    // 11. Secret never echoed back in GET /integrations/plugins
    const listAfter = await api('GET', '/integrations/plugins', { token: adminToken });
    check(
      'PM-21',
      'GET /integrations/plugins never leaks plaintext signing secret',
      !listAfter.text.includes(signingSecret)
    );

    // 12. Credential revocation suspends connector & clears secret
    const revokeRes = await api('POST', '/integrations/plugins/plg-custom-webhook/revoke-credentials', { token: adminToken });
    check(
      'PM-22',
      'Credential revocation clears secret and suspends connector',
      revokeRes.status === 200 &&
        revokeRes.json?.data?.credentialsRevoked === true &&
        revokeRes.json?.data?.status === 'SUSPENDED'
    );

    // 13. Six-country GCC governance matrix & VAT non-applicability for QA/KW
    const govRes = await api('GET', '/governance/jurisdictions', { token: adminToken });
    const govList: any[] = govRes.json?.data?.jurisdictions || [];
    const qa = govList.find((j) => j.jurisdiction === 'QA');
    const kw = govList.find((j) => j.jurisdiction === 'KW');
    const ae = govList.find((j) => j.jurisdiction === 'AE');
    const sa = govList.find((j) => j.jurisdiction === 'SA');
    check(
      'PM-23',
      'Six-country governance matrix reports AE/SA internally validated and QA/KW VAT not applicable',
      govRes.status === 200 &&
        govList.length === 6 &&
        ae?.engineeringStatus === 'INTERNALLY_VALIDATED_SCENARIOS' &&
        sa?.engineeringStatus === 'INTERNALLY_VALIDATED_SCENARIOS' &&
        ae?.externalLegalCertified === false &&
        qa?.vatApplicable === false &&
        qa?.vatStatus === 'NOT_APPLICABLE' &&
        kw?.vatApplicable === false &&
        kw?.vatStatus === 'NOT_APPLICABLE'
    );

    // 14. Four-tier commercial plans & server-side connector entitlement gating
    const plansRes = await api('GET', '/commercial/plans', { token: adminToken });
    check('PM-24', 'Commercial plan catalogue exposes 4 configurable tiers', plansRes.status === 200 && plansRes.json?.data?.plans?.length === 4);

    const downgradeRes = await api('PATCH', '/commercial/subscription', {
      token: adminToken,
      body: { planTier: 'STARTER' },
    });
    check('PM-25', 'Admin can update tenant subscription tier to STARTER', downgradeRes.status === 200 && downgradeRes.json?.data?.plan?.tier === 'STARTER');

    const gatedInstall = await api('POST', '/integrations/plugins/plg-sap-s4hana/install', {
      token: adminToken,
      body: { config: {} },
    });
    check(
      'PM-26',
      'STARTER plan blocks installing ENTERPRISE SAP connector (403 PLAN_UPGRADE_REQUIRED)',
      gatedInstall.status === 403 && gatedInstall.json?.error?.code === 'PLAN_UPGRADE_REQUIRED'
    );

    // Restore ENTERPRISE plan
    await api('PATCH', '/commercial/subscription', { token: adminToken, body: { planTier: 'ENTERPRISE' } });

    // 15. RBAC visibility & permission matrix check for Platform Super Admin
    const effRes = await api('GET', '/rbac/effective-access?country=ALL', { token: adminToken });
    const effRoutes: string[] = effRes.json?.data?.authorizedRoutes || [];
    const effPerms: string[] = effRes.json?.data?.permissions || [];
    check(
      'PM-27',
      'Platform Super Admin sees integrations route with CRUD+Approve and NO Export on plugin_manager',
      effRes.status === 200 &&
        effRoutes.includes('integrations') &&
        effPerms.includes('plugin_manager.read') &&
        effPerms.includes('plugin_manager.create') &&
        effPerms.includes('plugin_manager.update') &&
        effPerms.includes('plugin_manager.delete') &&
        effPerms.includes('plugin_manager.approve') &&
        !effPerms.includes('plugin_manager.export'),
      `routes=${effRoutes.includes('integrations')}, perms=${effPerms.filter((p) => p.startsWith('plugin_manager.')).join(',')}`
    );
  } finally {
    server.closeAllConnections?.();
    server.close();
    try {
      store.db.close();
    } catch {}
    fs.rmSync(tmpDir, { recursive: true, force: true });
    process.env.VAULT_ENCRYPTION_KEY = prevEnv.VAULT_ENCRYPTION_KEY;
    process.env.BOOTSTRAP_SECRET = prevEnv.BOOTSTRAP_SECRET;
    process.env.BOOTSTRAP_ALLOW_SUPER_ADMIN = prevEnv.BOOTSTRAP_ALLOW_SUPER_ADMIN;
    process.env.ENABLE_DEMO_LOGIN = prevEnv.ENABLE_DEMO_LOGIN;
    process.env.NODE_ENV = prevEnv.NODE_ENV;
  }

  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\nPlugin Manager Tests: ${passed} passed, ${failed} failed\n`);
  return { passed, failed, results };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  runPluginManagerTests()
    .then(({ failed }) => process.exit(failed > 0 ? 1 : 0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
