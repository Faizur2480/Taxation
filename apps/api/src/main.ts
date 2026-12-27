import express, { Express, Request, Response, Router } from 'express';
import { HealthController } from './modules/health/health.controller';
import {
  AuthController,
  WorkspacesController,
  JurisdictionsController,
  CurrenciesController,
  MeController,
  RoleAssignmentsController,
  UsersController,
  CompaniesController,
  EntitiesController,
  BranchesController,
  TransactionsController,
  TaxController,
  RisksController,
  DocumentsController,
  ComplianceController,
  ApprovalsController,
  NotificationsController,
  DashboardController,
  AuditLogsController,
  RulesEngineController,
  RiskEngineController,
  EvidenceAuditController,
  WorkflowEngineController,
  VerticalSliceController,
  AccountingController,
  TenantConfigController,
} from './modules/controllers';
import {
  authenticateAndResolveTenantContext,
  requireAuth,
  requirePermission,
} from './common/middleware/auth-tenant.middleware';
import { correlationIdMiddleware } from './common/middleware/correlation-id.middleware';
import { requestTraceMiddleware } from './common/middleware/request-trace.middleware';
import { createAuthRateLimiter } from './common/middleware/auth-rate-limit.middleware';
import { createE2ERouter } from './modules/e2e/e2e.router';
import { buildSecurityCapabilities, isScenarioModelerEnabled } from './modules/security/securityCapabilities';
import { SqlitePlatformStore } from './persistence/SqlitePlatformStore';

export const API_V1_MODULES = [
  { name: 'Authentication', path: '/api/v1/auth', controller: AuthController },
  { name: 'Workspaces', path: '/api/v1/workspaces', controller: WorkspacesController },
  { name: 'Jurisdictions', path: '/api/v1/jurisdictions', controller: JurisdictionsController },
  { name: 'Currencies', path: '/api/v1/currencies', controller: CurrenciesController },
  { name: 'Me Profile & Scopes', path: '/api/v1/me', controller: MeController },
  { name: 'Users & Roles', path: '/api/v1/users', controller: UsersController },
  { name: 'Companies', path: '/api/v1/companies', controller: CompaniesController },
  { name: 'Entities', path: '/api/v1/entities', controller: EntitiesController },
  { name: 'Branches', path: '/api/v1/branches', controller: BranchesController },
  { name: 'Transactions', path: '/api/v1/transactions', controller: TransactionsController },
  { name: 'Tax Engine', path: '/api/v1/tax', controller: TaxController },
  { name: 'Risks', path: '/api/v1/risks', controller: RisksController },
  { name: 'Documents', path: '/api/v1/documents', controller: DocumentsController },
  { name: 'Compliance', path: '/api/v1/compliance', controller: ComplianceController },
  { name: 'Approvals', path: '/api/v1/approvals', controller: ApprovalsController },
  { name: 'Dashboard', path: '/api/v1/dashboard', controller: DashboardController },
  { name: 'Audit Logs', path: '/api/v1/audit-logs', controller: AuditLogsController },
  { name: 'Notifications', path: '/api/v1/notifications', controller: NotificationsController },
  { name: 'Accounting Engine', path: '/api/v1/accounting', controller: AccountingController },
];

export function getApiV1Registry() {
  return API_V1_MODULES;
}

export interface ApiAppOptions {
  preRouteMiddleware?: express.RequestHandler;
}

export function createApiApp(options: ApiAppOptions = {}): Express {
  const app = express();
  app.disable('x-powered-by');

  // Trust proxy ONLY when explicitly configured so spoofed X-Forwarded-For headers are ignored by default.
  const trustProxyRaw = process.env.TRUST_PROXY?.trim();
  if (trustProxyRaw) {
    if (trustProxyRaw === 'true') app.set('trust proxy', true);
    else if (trustProxyRaw === 'false') app.set('trust proxy', false);
    else if (/^\d+$/.test(trustProxyRaw)) app.set('trust proxy', Number(trustProxyRaw));
    else app.set('trust proxy', trustProxyRaw);
  } else {
    app.set('trust proxy', false);
  }

  // Baseline Security Headers (no X-Frame-Options to preserve iframe preview compatibility)
  app.use((req: Request, res: Response, next: express.NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    const origin = req.headers.origin;
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    if (origin && host) {
      try {
        if (new URL(origin).host === host) {
          res.setHeader('Access-Control-Allow-Origin', origin);
          res.setHeader('Access-Control-Allow-Credentials', 'true');
          res.setHeader('Vary', 'Origin');
          res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Jurisdiction-Id, X-Request-Id');
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
        }
      } catch {
        // Ignore malformed Origin header
      }
    }
    if (req.method === 'OPTIONS') return res.status(204).end();
    next();
  });

  // Security, Observability & Trace Middleware (BEFORE body parsers so 400/413/401/404/500 API & health requests are all traced and counted)
  app.use(correlationIdMiddleware);
  if (options.preRouteMiddleware) {
    app.use(options.preRouteMiddleware);
  }
  app.use(requestTraceMiddleware);

  // Public Operational Probes (registered BEFORE body parsers & auth middleware; never depend on Bearer tokens)
  app.get('/health', HealthController.handleHealth);
  app.get('/health/live', HealthController.handleLiveness);
  app.get('/healthz', HealthController.handleLiveness);
  app.get('/health/ready', HealthController.handleReadiness);
  app.get('/readiness', HealthController.handleReadiness);

  app.use(
    express.json({
      limit: '20mb',
      verify: (req: any, _res, buf) => {
        if (buf && buf.length > 0) {
          req.rawBody = buf.toString('utf8');
        }
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: '20mb' }));

  // Mount durable SQLite + live Gemini E2E workflow router (self-contained RS256 auth)
  app.use('/api/v1/e2e', createE2ERouter());

  // API v1 Router (auth context scoped strictly to /api/v1 so operational probes & static assets stay unaffected)
  const v1Router = Router();
  v1Router.use(authenticateAndResolveTenantContext);

  const legacyLoginRateLimit = createAuthRateLimiter({
    scope: 'v1-login',
    maxPerIp: 60,
    maxPerIpAndAccount: 10,
    maxPerAccount: 25,
    windowMs: 15 * 60 * 1000,
    maxEntries: 10_000,
  });
  const legacyTokenRateLimit = createAuthRateLimiter({
    scope: 'v1-token',
    maxPerIp: 30,
    windowMs: 60 * 1000,
    maxEntries: 5_000,
  });
  const requireLegacyAuthEnabled = (_req: Request, res: Response, next: express.NextFunction) => {
    const allowed = process.env.NODE_ENV !== 'production' && process.env.ALLOW_LEGACY_V1_AUTH === 'true';
    if (!allowed) {
      return res.status(410).json({
        success: false,
        error: {
          code: 'LEGACY_AUTH_DISABLED',
          message: 'Legacy in-memory authentication is disabled. Use /api/v1/e2e/auth/* with RS256 and salted scrypt.',
          statusCode: 410,
        },
      });
    }
    return next();
  };

  // Public Auth Endpoints (disabled by default in externally accessible / production environments)
  v1Router.post('/auth/login', legacyLoginRateLimit, requireLegacyAuthEnabled, AuthController.login);
  v1Router.post('/auth/refresh', legacyTokenRateLimit, requireLegacyAuthEnabled, AuthController.refresh);
  v1Router.post('/auth/mfa/verify', legacyTokenRateLimit, requireLegacyAuthEnabled, AuthController.verifyMfa);

  // Default-Deny Authentication Gate for all remaining /api/v1 routes
  v1Router.use(requireAuth);

  // Authenticated Auth Endpoints
  v1Router.get('/auth/me', AuthController.me);
  v1Router.post('/auth/mfa/enroll', AuthController.enrollMfa);

  // Authoritative Security Capabilities Registry (P00-03 — auth required)
  v1Router.get('/security/capabilities', (req: Request, res: Response) => {
    const authCtx = (req as any).authContext || (req as any).user;
    let store: SqlitePlatformStore | null = null;
    try {
      store = SqlitePlatformStore.getInstance();
    } catch {
      store = null;
    }
    const snapshot = buildSecurityCapabilities(store, {
      tenantId: authCtx?.tenantId,
      userId: authCtx?.userId || authCtx?.id,
    });
    res.json({ success: true, data: snapshot });
  });

  // Block Scenario Modeler routes unless explicitly enabled (P00-08)
  v1Router.use('/scenarios', (_req: Request, res: Response, next: express.NextFunction) => {
    if (!isScenarioModelerEnabled()) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'SCENARIO_MODELER_DISABLED',
          message: 'Scenario Modeler is unavailable pending tax-rule verification.',
          statusCode: 403,
        },
      });
    }
    return next();
  });

  // Workspaces (Section 37)
  v1Router.get('/workspaces', WorkspacesController.getCurrentWorkspace);
  v1Router.post('/workspaces/switch', WorkspacesController.switchWorkspace);

  // Jurisdictions & Currencies Master Data (Section 4 & 5)
  v1Router.get('/jurisdictions', JurisdictionsController.list);
  v1Router.get('/jurisdictions/:id', JurisdictionsController.get);
  v1Router.get('/currencies', CurrenciesController.list);
  v1Router.get('/currencies/:id', CurrenciesController.get);

  // Me endpoints (Section 37)
  v1Router.get('/me/roles', MeController.getRoles);
  v1Router.get('/me/permissions', MeController.getPermissions);
  v1Router.get('/me/entity-scopes', MeController.getEntityScopes);

  // Role Assignments Admin (Section 38)
  v1Router.get('/users/:id/role-assignments', requirePermission('admin.roles.manage'), RoleAssignmentsController.listForUser);
  v1Router.post('/users/:id/role-assignments', requirePermission('admin.roles.manage'), RoleAssignmentsController.create);
  v1Router.patch('/users/:id/role-assignments/:assignmentId', requirePermission('admin.roles.manage'), RoleAssignmentsController.update);
  v1Router.delete('/users/:id/role-assignments/:assignmentId', requirePermission('admin.roles.manage'), RoleAssignmentsController.delete);

  // Users
  v1Router.get('/users', requirePermission('admin.users.manage'), UsersController.list);

  // Companies
  v1Router.get('/companies', requirePermission('company.read'), CompaniesController.list);
  v1Router.get('/companies/:id', requirePermission('company.read'), CompaniesController.get);
  v1Router.post('/companies', requirePermission('company.create'), CompaniesController.create);
  v1Router.put('/companies/:id', requirePermission('company.update'), CompaniesController.update);
  v1Router.delete('/companies/:id', requirePermission('company.delete'), CompaniesController.delete);

  // Entities
  v1Router.get('/entities', requirePermission('entity.read'), EntitiesController.list);
  v1Router.get('/entities/:id', requirePermission('entity.read'), EntitiesController.get);
  v1Router.post('/entities', requirePermission('entity.create'), EntitiesController.create);
  v1Router.put('/entities/:id', requirePermission('entity.update'), EntitiesController.update);
  v1Router.delete('/entities/:id', requirePermission('entity.update'), EntitiesController.delete);

  // Branches
  v1Router.get('/branches', requirePermission('entity.read'), BranchesController.list);

  // Transactions (Multi-Currency)
  v1Router.get('/transactions', requirePermission('transaction.read'), TransactionsController.list);
  v1Router.get('/transactions/:id', requirePermission('transaction.read'), TransactionsController.get);
  v1Router.post('/transactions', requirePermission('transaction.create'), TransactionsController.create);
  v1Router.put('/transactions/:id', requirePermission('transaction.update'), TransactionsController.update);
  v1Router.post('/transactions/:id/approve', requirePermission('transaction.approve'), TransactionsController.approve);

  // Tax Engine
  v1Router.get('/tax/rule-packs', requirePermission('tax.read'), TaxController.listRulePacks);
  v1Router.post('/tax/precheck', requirePermission('tax.calculate'), TaxController.precheck);
  v1Router.post('/tax/evaluate', requirePermission('tax.calculate'), TaxController.precheck);

  // Approvals / Workflow
  v1Router.get('/approvals', ApprovalsController.list);
  v1Router.get('/approvals/:id', ApprovalsController.get);
  v1Router.post('/approvals', requirePermission('approval.create'), ApprovalsController.create);
  v1Router.post('/approvals/:id/action', requirePermission('approval.approve'), ApprovalsController.takeAction);

  // Dashboard Metrics
  v1Router.get('/dashboard/metrics', DashboardController.getMetrics);
  v1Router.get('/dashboard/jurisdictions', DashboardController.getJurisdictions);

  // Risks, Compliance, Documents, Notifications, Audit
  v1Router.get('/risks', requirePermission('risk.read'), RisksController.list);
  v1Router.get('/compliance', requirePermission('compliance.read'), ComplianceController.list);
  v1Router.get('/documents', requirePermission('document.read'), DocumentsController.list);
  v1Router.get('/audit-logs', requirePermission('audit.read'), AuditLogsController.list);
  v1Router.get('/notifications', NotificationsController.list);

  // Segment 11: Deterministic Tax Rules Engine
  v1Router.get('/rules-engine/rules', requirePermission('tax.read'), RulesEngineController.listRules);
  v1Router.get('/rules-engine/rules/:ruleId', requirePermission('tax.read'), RulesEngineController.getRule);
  v1Router.post('/rules-engine/evaluate', requirePermission('tax.calculate'), RulesEngineController.evaluate);

  // Segment 12: Explainable Risk Engine
  v1Router.post('/risk-engine/evaluate', requirePermission('tax.calculate'), RiskEngineController.evaluateRisks);
  v1Router.get('/risk-engine/risks', requirePermission('risk.read'), RiskEngineController.listRisks);
  v1Router.post('/risk-engine/risks/:riskId/transition', requirePermission('risk.resolve'), RiskEngineController.transitionRisk);

  // Segment 13: Evidence Graph & Immutable Audit Foundation
  v1Router.get('/evidence-audit/trace/:transactionId', requirePermission('audit.read'), EvidenceAuditController.getTraceGraph);
  v1Router.get('/evidence-audit/verify/:graphId', requirePermission('audit.read'), EvidenceAuditController.verifyIntegrity);
  v1Router.get('/evidence-audit/ledger', requirePermission('audit.read'), EvidenceAuditController.getLedgerLogs);
  v1Router.get('/evidence-audit/ledger/verify', requirePermission('audit.read'), EvidenceAuditController.verifyLedger);

  // Segment 14: Configurable Workflow & Tax-Sensitive Approvals
  v1Router.get('/workflow/instances', WorkflowEngineController.listInstances);
  v1Router.get('/workflow/instances/:instanceId', WorkflowEngineController.getInstance);
  v1Router.post('/workflow/instances/:instanceId/action', requirePermission('approval.approve'), WorkflowEngineController.executeAction);

  // Segment 14: The First Vertical Slice Orchestration
  v1Router.post('/vertical-slice/execute', requirePermission('tax.calculate'), VerticalSliceController.execute);

  // Double-Entry Accounting Engine
  v1Router.get('/accounting/accounts', requirePermission('transaction.read'), AccountingController.listAccounts);
  v1Router.post('/accounting/accounts', requirePermission('transaction.create'), AccountingController.createAccount);
  v1Router.get('/accounting/periods', requirePermission('transaction.read'), AccountingController.listPeriods);
  v1Router.post('/accounting/periods', requirePermission('transaction.approve'), AccountingController.createPeriod);
  v1Router.post('/accounting/periods/:id/close', requirePermission('transaction.approve'), AccountingController.closePeriod);
  v1Router.get('/accounting/journals', requirePermission('transaction.read'), AccountingController.listJournals);
  v1Router.post('/accounting/journals', requirePermission('transaction.create'), AccountingController.createJournal);
  v1Router.post('/accounting/journals/draft-from-invoice', requirePermission('transaction.create'), AccountingController.draftFromInvoice);
  v1Router.post('/accounting/journals/:id/submit', requirePermission('transaction.create'), AccountingController.submitJournal);
  v1Router.post('/accounting/journals/:id/approve', requirePermission('transaction.approve'), AccountingController.approveJournal);
  v1Router.post('/accounting/journals/:id/post', requirePermission('transaction.approve'), AccountingController.postJournal);
  v1Router.get('/accounting/trial-balance', requirePermission('report.generate'), AccountingController.trialBalance);

  // Tenant Configuration (Country Packs & Tenant Overrides)
  v1Router.get('/country-packs', TenantConfigController.getCountryPacks);
  v1Router.get('/tenants/:id/config', requirePermission('jurisdiction_config.view'), TenantConfigController.getTenantConfig);
  v1Router.post('/tenants/:id/config', requirePermission('jurisdiction_config.manage'), TenantConfigController.setTenantConfig);

  app.use('/api/v1', v1Router);

  // Sanitized JSON / Express error handler (prevents raw stack trace exposure)
  app.use((err: any, req: Request, res: Response, _next: express.NextFunction) => {
    const isMalformedJson = err instanceof SyntaxError && (err as any).status === 400 && 'body' in err;
    const statusCode = isMalformedJson ? 400 : (err?.statusCode || err?.status || 500);
    const code = isMalformedJson ? 'BAD_REQUEST' : (err?.code || (statusCode >= 500 ? 'INTERNAL_SERVER_ERROR' : 'VALIDATION_ERROR'));
    const message = isMalformedJson ? 'Malformed JSON request body' : (statusCode >= 500 ? 'An unexpected server error occurred' : err?.message || 'Request failed');

    res.status(statusCode).json({
      success: false,
      error: {
        code,
        message,
        statusCode,
        correlationId: (req as any)?.correlationId || `corr-${Date.now()}`,
        timestamp: new Date().toISOString(),
      },
    });
  });

  return app;
}
