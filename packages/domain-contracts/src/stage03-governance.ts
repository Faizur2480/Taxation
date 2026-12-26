import { DomainId } from './stage02-requirements';

export type ImplementationClassification =
  | 'EXISTS'
  | 'PARTIALLY_IMPLEMENTED'
  | 'TO_BUILD'
  | 'REQUIRES_VALIDATION';

export interface ArchitectureDecisionRecord {
  adrId: string;
  title: string;
  status: 'ACCEPTED_TECHNICAL' | 'PROPOSED' | 'SUPERSEDED';
  context: string;
  problemStatement: string;
  optionsConsidered: string[];
  selectedDecision: string;
  technicalRationale: string;
  consequences: string[];
  affectedDomains: DomainId[];
  contractReferences: string[];
  approvalHistory: {
    technicalReview: string;
    a1SecurityReview: string;
    productOwnerApproval: 'PENDING' | 'APPROVED' | 'REJECTED';
  };
}

export interface ArchitectureGapItem {
  area: string;
  domain: DomainId | 'infrastructure';
  classification: ImplementationClassification;
  currentState: string;
  targetState: string;
  gapDescription: string;
  dependencies: string[];
  owner: string;
  evidencePaths: string[];
}

export interface SharedContractRegistryEntry {
  contractId: string;
  name: string;
  version: string;
  sourceFile: string;
  owner: string;
  consumerDomains: DomainId[];
  schemaValidation: string;
  compatibilityPolicy: string;
  securityReview: string;
  a1ReviewDecision: 'APPROVED_TECHNICAL' | 'PENDING_REVIEW';
  productOwnerApproval: 'PENDING' | 'APPROVED' | 'REJECTED';
}

export const STAGE03_ADR_REGISTRY: ArchitectureDecisionRecord[] = [
  {
    adrId: 'ADR-001',
    title: 'Modular Monolith with Strict Domain Boundaries',
    status: 'ACCEPTED_TECHNICAL',
    context: 'Multi-jurisdiction GCC tax, accounting, workflow, and document workloads require ACID consistency.',
    problemStatement: 'Prevent distributed-transaction overhead while maintaining modular domain separation.',
    optionsConsidered: ['Microservices per domain', 'Modular Monolith with hexagonal package boundaries'],
    selectedDecision: 'Use Express/TypeScript modular monolith with isolated domain packages under packages/*.',
    technicalRationale: 'Preserves ACID ledger/audit writes and zero circular dependencies (verified by AR-1).',
    consequences: ['ACID consistency across GL & audit', 'Clean extraction seams for AI/tax services'],
    affectedDomains: ['identity', 'tenancy', 'billing', 'tax', 'workflow', 'audit'],
    contractReferences: ['CON-006'],
    approvalHistory: { technicalReview: 'A3 PASS', a1SecurityReview: 'A1 PASS', productOwnerApproval: 'PENDING' },
  },
  {
    adrId: 'ADR-002',
    title: 'Deterministic Versioned Tax Rule Packs Independent of AI',
    status: 'ACCEPTED_TECHNICAL',
    context: 'GCC tax authorities require 100% deterministic, reproducible calculations.',
    problemStatement: 'LLMs are probabilistic and cannot be trusted with statutory tax math.',
    optionsConsidered: ['LLM-computed tax totals', 'Deterministic TypeScript rule packs + integer minor units'],
    selectedDecision: 'Implement all tax math as deterministic versioned rule packs using integer minor units (AR-6).',
    technicalRationale: 'Eliminates floating-point drift and guarantees legal repeatability.',
    consequences: ['100% reproducible tax outputs', 'AI restricted to proposals & RAG narration'],
    affectedDomains: ['tax', 'billing', 'advisory'],
    contractReferences: ['CON-001'],
    approvalHistory: { technicalReview: 'A3 PASS', a1SecurityReview: 'A1 PASS', productOwnerApproval: 'PENDING' },
  },
  {
    adrId: 'ADR-003',
    title: 'Multi-Tenant Hierarchical Isolation & PG16 RLS Remediation',
    status: 'ACCEPTED_TECHNICAL',
    context: 'Advisory firms and holding groups require strict tenant and entity isolation.',
    problemStatement: 'Prevent cross-tenant leakage at API and database layers.',
    optionsConsidered: ['Separate DB per tenant', 'Shared schema with strict tenant_id scoping + PG16 FORCE RLS'],
    selectedDecision: 'Enforce tenant_id scoping in middleware/store and forward-only FORCE RLS (006_secure_tenant_rls.sql).',
    technicalRationale: 'Supports scalable tenancy while removing app.is_superadmin bypass from 002.',
    consequences: ['Cross-tenant requests return 403/404', 'PG16 live RLS verification still pending infra'],
    affectedDomains: ['tenancy', 'client', 'billing', 'documents', 'audit'],
    contractReferences: ['CON-006'],
    approvalHistory: { technicalReview: 'A3 PASS', a1SecurityReview: 'A1 CONDITIONAL (PG16 pending)', productOwnerApproval: 'PENDING' },
  },
  {
    adrId: 'ADR-004',
    title: 'RS256 Asymmetric JWT Identity & Refresh Family Rotation',
    status: 'ACCEPTED_TECHNICAL',
    context: 'Sessions must survive SPA reloads safely without storing bearer tokens in localStorage.',
    problemStatement: 'Prevent XSS token theft and refresh-token replay attacks.',
    optionsConsidered: ['localStorage JWT', 'In-memory RS256 access token + HttpOnly refresh cookie rotation'],
    selectedDecision: 'Hold RS256 JWT in memory only; rotate opaque refresh tokens in HttpOnly cookies with replay family revocation.',
    technicalRationale: 'Eliminates localStorage token exfiltration and detects replay immediately.',
    consequences: ['Requires persistent RS256 keys in production', 'OIDC SSO adapter ready when IdP configured'],
    affectedDomains: ['identity', 'tenancy'],
    contractReferences: ['CON-005'],
    approvalHistory: { technicalReview: 'A3 PASS', a1SecurityReview: 'A1 PASS', productOwnerApproval: 'PENDING' },
  },
  {
    adrId: 'ADR-005',
    title: '16-Role Authoritative RBAC with Read-Only Hard Guard & SoD',
    status: 'ACCEPTED_TECHNICAL',
    context: 'Platform serves 16 distinct executive, tax, finance, practice, audit, and client roles.',
    problemStatement: 'Prevent privilege escalation and self-approval across workflows.',
    optionsConsidered: ['Frontend-only role hiding', 'Backend requirePerm() + HTTP verb hard guard + SoD checks'],
    selectedDecision: 'Enforce 16 AppRoles on backend via requirePerm(), block AUDITOR/CLIENT_USER mutations (403), and reject self-approval.',
    technicalRationale: 'Backend remains single source of truth; frontend Sidebar fails closed.',
    consequences: ['Zero frontend-only security', 'Country-wise RBAC bridged cleanly via RbacPermissionEngine'],
    affectedDomains: ['identity', 'workflow', 'tax', 'billing'],
    contractReferences: ['CON-002', 'CON-006'],
    approvalHistory: { technicalReview: 'A3 PASS', a1SecurityReview: 'A1 PASS', productOwnerApproval: 'PENDING' },
  },
  {
    adrId: 'ADR-006',
    title: 'Centralized Entitlement Service (AR-5)',
    status: 'ACCEPTED_TECHNICAL',
    context: 'Module access depends on commercial subscription tier in addition to RBAC role.',
    problemStatement: 'Direct SQL queries to rbac_tenant_module_subscriptions risk inconsistent gating.',
    optionsConsidered: ['Inline SQL per router', 'Central EntitlementService implementing IEntitlementService'],
    selectedDecision: 'Route all subscription reads and writes through EntitlementService (AR-5).',
    technicalRationale: 'Single entry point guarantees no role permission can bypass an unsubscribed module.',
    consequences: ['Consistent subscription gating', 'Ready for future Stripe/billing webhook integration'],
    affectedDomains: ['entitlements', 'identity', 'billing'],
    contractReferences: ['CON-002'],
    approvalHistory: { technicalReview: 'A3 PASS', a1SecurityReview: 'A1 PASS', productOwnerApproval: 'PENDING' },
  },
  {
    adrId: 'ADR-007',
    title: 'Sandboxed Plugin Architecture with Zero Direct DB Access (AR-3)',
    status: 'ACCEPTED_TECHNICAL',
    context: 'ERP, accounting, and government connectors extend platform capabilities.',
    problemStatement: 'Prevent plugins from executing arbitrary SQL or SSRF requests.',
    optionsConsidered: ['Direct store injection into plugins', 'PluginSandboxExecutor + SSRF URL validation + capability allowlist'],
    selectedDecision: 'Enforce IPluginSandboxContract with directDatabaseAccess=false and static import-boundary verification.',
    technicalRationale: 'Isolates ledger tables and internal networks from connector code.',
    consequences: ['Zero direct DB imports in packages/enterprise-integrations', 'Marketplace billing still P1/P2'],
    affectedDomains: ['plugins', 'tenancy'],
    contractReferences: ['CON-003'],
    approvalHistory: { technicalReview: 'A3 PASS', a1SecurityReview: 'A1 PASS', productOwnerApproval: 'PENDING' },
  },
  {
    adrId: 'ADR-008',
    title: 'Standardized Domain Event Envelope & DLQ Policy',
    status: 'ACCEPTED_TECHNICAL',
    context: 'Async workflows (notifications, regulatory publish, OCR) require idempotent event contracts.',
    problemStatement: 'Prevent duplicate event processing and untraceable async failures.',
    optionsConsidered: ['Ad-hoc JSON payloads', 'IDomainEventEnvelope + IEventBusContract with idempotencyKey & DLQ'],
    selectedDecision: 'Standardize event naming (<domain>.<entity>.<action>), schemaVersion, correlationId, and DLQ policy.',
    technicalRationale: 'Enables safe retries and replay without double-posting.',
    technicalNotes: undefined as never,
    consequences: ['Idempotent notification queue implemented', 'Redis/BullMQ distributed bus pending live Redis infra'],
    affectedDomains: ['notifications', 'workflow', 'documents'],
    contractReferences: ['CON-004'],
    approvalHistory: { technicalReview: 'A3 PASS', a1SecurityReview: 'A1 PASS', productOwnerApproval: 'PENDING' },
  } as ArchitectureDecisionRecord,
  {
    adrId: 'ADR-009',
    title: 'Cryptographic Hash-Chained Immutable Audit Trail (AR-7)',
    status: 'ACCEPTED_TECHNICAL',
    context: 'Tax authorities require tamper-evident logs of approvals, postings, and overrides.',
    problemStatement: 'Standard logs can be silently altered or deleted.',
    optionsConsidered: ['Plain append-only table', 'Per-tenant SHA-256 hash chain + SQLite/PG DELETE/UPDATE triggers'],
    selectedDecision: 'Chain every audit entry to prev_hash via SHA-256 and block DELETE/UPDATE via DB triggers.',
    technicalRationale: 'Any tampering immediately breaks verifyAuditChain().',
    consequences: ['Full auditability of 96-persona switches & financial postings', '10-year retention supported'],
    affectedDomains: ['audit', 'tenancy', 'billing', 'tax'],
    contractReferences: ['CON-005'],
    approvalHistory: { technicalReview: 'A3 PASS', a1SecurityReview: 'A1 PASS', productOwnerApproval: 'PENDING' },
  },
  {
    adrId: 'ADR-010',
    title: 'Isolated AI Service Boundary, Prompt Firewall & Human-in-the-Loop',
    status: 'ACCEPTED_TECHNICAL',
    context: 'Gemini AI assists with invoice classification and RAG lookups.',
    problemStatement: 'Prevent prompt injection, hallucinated citations, and autonomous financial postings.',
    optionsConsidered: ['Direct client-side LLM calls', 'Server-side GeminiIntelligenceService with firewall, grounding & human gate'],
    selectedDecision: 'Isolate Gemini behind GeminiIntelligenceService with prompt firewall, requiresHumanConfirmation=true, and audit logging.',
    technicalRationale: 'Fails closed when GEMINI_API_KEY is unset and never posts GL/tax entries autonomously.',
    consequences: ['Zero hallucinated citations on unmatched RAG queries', 'Live Gemini calls blocked until key provisioned'],
    affectedDomains: ['advisory', 'tax', 'audit'],
    contractReferences: ['CON-001', 'CON-005'],
    approvalHistory: { technicalReview: 'A3 PASS', a1SecurityReview: 'A1 PASS', productOwnerApproval: 'PENDING' },
  },
];

export const STAGE03_GAP_ANALYSIS: ArchitectureGapItem[] = [
  {
    area: 'Identity & Authentication',
    domain: 'identity',
    classification: 'EXISTS',
    currentState: 'RS256 JWT, scrypt, TOTP MFA, refresh rotation, 16-role RBAC active in SQLite/Express.',
    targetState: 'Centralized identity with external Enterprise OIDC SSO.',
    gapDescription: 'OIDC adapter exists (OidcSsoAdapter.ts) but live OIDC IdP credentials are not configured.',
    dependencies: ['AUTH_ISSUER_URL', 'OIDC_JWKS_URI'],
    owner: 'A5',
    evidencePaths: ['apps/api/src/modules/e2e/e2e.router.ts', 'apps/api/src/common/auth/OidcSsoAdapter.ts'],
  },
  {
    area: 'Multi-Tenancy & PG16 RLS',
    domain: 'tenancy',
    classification: 'PARTIALLY_IMPLEMENTED',
    currentState: 'Strict tenant scoping verified in SQLite; forward-only PG16 RLS migrations 006/007 authored.',
    targetState: 'Live PostgreSQL 16 + FORCE RLS verified in staging.',
    gapDescription: 'No live PG16 instance or Docker daemon running; 001/005 migration reconciliation requires DBA execution.',
    dependencies: ['DATABASE_URL', 'PostgreSQL 16'],
    owner: 'A5',
    evidencePaths: ['infrastructure/database/migrations/006_secure_tenant_rls.sql', 'scripts/verify-pg16-rls.sql'],
  },
  {
    area: 'Central Entitlements',
    domain: 'entitlements',
    classification: 'EXISTS',
    currentState: 'EntitlementService implements IEntitlementService and gates RbacPermissionEngine & rbac.router.',
    targetState: 'Central entitlement service with automated commercial billing webhooks.',
    gapDescription: 'Technical gating complete; PO commercial pricing/dunning/proration policy approval pending (B6).',
    dependencies: ['PO Commercial Approval'],
    owner: 'A12',
    evidencePaths: ['apps/api/src/services/EntitlementService.ts', 'scripts/verify-stage03-architecture.ts'],
  },
  {
    area: 'Plugin Ecosystem',
    domain: 'plugins',
    classification: 'PARTIALLY_IMPLEMENTED',
    currentState: 'PluginRegistry, PluginLifecycleService, and PluginSandboxExecutor enforce AR-3 (no direct DB access).',
    targetState: 'Full third-party marketplace, revenue share, and dynamic connector runtime.',
    gapDescription: 'Core sandbox & SSRF guards exist; external marketplace billing & third-party publishing pipeline are P2/TO_BUILD.',
    dependencies: ['CON-003'],
    owner: 'A10',
    evidencePaths: ['packages/enterprise-integrations/src/services/PluginSandboxExecutor.ts'],
  },
  {
    area: 'GCC Tax Engine & Rule Packs',
    domain: 'tax',
    classification: 'REQUIRES_VALIDATION',
    currentState: 'Deterministic rule packs and golden specs implemented for all 6 GCC countries.',
    targetState: 'Legally certified rule packs with live authority sandbox e-filing.',
    gapDescription: 'AE/SA pending final approval; QA/BH/OM/KW pending local legal SME signoff; gov sandbox certs missing.',
    dependencies: ['Local Legal SME Signoff', 'Gov Sandbox Certs'],
    owner: 'A8',
    evidencePaths: ['services/tax-engine/src/index.ts', 'tests/tax-golden/index.ts'],
  },
  {
    area: 'AI Integration Boundary',
    domain: 'advisory',
    classification: 'PARTIALLY_IMPLEMENTED',
    currentState: 'GeminiIntelligenceService enforces prompt firewall, ADR-009 tags, human gate, and audit logs.',
    targetState: 'Live Gemini API + FastAPI RAG microservice with quota/billing controls.',
    gapDescription: 'GEMINI_API_KEY is unset in .env; live @google/genai calls fail closed as designed.',
    dependencies: ['GEMINI_API_KEY', 'AI_SERVICE_URL'],
    owner: 'A8',
    evidencePaths: ['apps/api/src/services/GeminiIntelligenceService.ts', 'apps/ai-service/main.py'],
  },
  {
    area: 'Billing, Accounting & Bank Feeds',
    domain: 'billing',
    classification: 'PARTIALLY_IMPLEMENTED',
    currentState: 'Balanced integer minor-unit GL journals, AP/AR, invoicing, reversals, and period locking verified.',
    targetState: 'Live bank-feed ingestion and PO-approved AP settlement COA mapping.',
    gapDescription: 'No live bank-feed credentials; AP settlement COA mapping awaits PO decision (PO-03).',
    dependencies: ['Bank Sandbox Creds', 'PO-03'],
    owner: 'A12',
    evidencePaths: ['packages/accounting-core/src/AccountingEngine.ts', 'apps/api/src/services/FinancialSummaryService.ts'],
  },
  {
    area: 'Immutable Audit & Evidence',
    domain: 'audit',
    classification: 'EXISTS',
    currentState: 'Per-tenant SHA-256 hash chain + immutable DELETE trigger verified across all suites.',
    targetState: 'PG16 immutable audit partitions + SIEM export.',
    gapDescription: 'SQLite implementation verified; PG16 live trigger verification awaits PG16 staging.',
    dependencies: ['PostgreSQL 16'],
    owner: 'A9',
    evidencePaths: ['packages/evidence-audit/src/index.ts', 'apps/api/src/persistence/SqlitePlatformStore.ts'],
  },
];

export const STAGE03_AI_INTEGRATION_BOUNDARY = {
  gatewayService: 'apps/api/src/services/GeminiIntelligenceService.ts',
  pythonMicroservice: 'apps/ai-service/main.py',
  authAndTenantContext: 'All AI endpoints require RS256 Bearer session (requireE2EAuth) and tenantId scoping.',
  dataAccessRestrictions: 'AI cannot query SQL directly; RAG reads only tenant-scoped or verified statutory corpus.',
  promptInjectionControls: 'Regex & heuristic prompt firewall blocks injection payloads with HTTP 400.',
  toolInvocationPermissions: 'AI has zero write/post permissions; cannot post GL journals or file tax returns.',
  sensitiveDataHandling: 'Prompts hashed via SHA-256; secrets and raw PII excluded from AI logs.',
  humanApprovalRequirements: 'requiresHumanConfirmation: true enforced; human confirmation logged before persistence.',
  auditLogging: 'AI operations written to e2e_ai_operation_logs; access restricted to audit.read (403 for ACCOUNTANT).',
  modelProviderIsolation: 'Provider abstracted behind GeminiIntelligenceService; fails closed when GEMINI_API_KEY unset.',
  failureAndFallbackBehavior: 'Deterministic rule engine and manual classification endpoints remain 100% operational if AI unavailable.',
};

export const STAGE03_SHARED_CONTRACTS_REGISTER: SharedContractRegistryEntry[] = [
  {
    contractId: 'CON-001',
    name: 'IJurisdictionRulePack & ITaxEngineService',
    version: '1.0.0',
    sourceFile: 'packages/domain-contracts/src/index.ts',
    owner: 'A8',
    consumerDomains: ['tax', 'billing', 'advisory', 'reporting'],
    schemaValidation: 'TypeScript strict interface + golden test vectors',
    compatibilityPolicy: 'Additive minor versions; breaking tax-law changes require new rulePackVersion',
    securityReview: 'Deterministic pure functions; zero network/DB side effects',
    a1ReviewDecision: 'APPROVED_TECHNICAL',
    productOwnerApproval: 'PENDING',
  },
  {
    contractId: 'CON-002',
    name: 'IEntitlementService',
    version: '1.0.0',
    sourceFile: 'packages/domain-contracts/src/index.ts',
    owner: 'A12',
    consumerDomains: ['entitlements', 'identity', 'tenancy', 'billing'],
    schemaValidation: 'Implemented by EntitlementService; verified by AR-5 runtime test',
    compatibilityPolicy: 'Backward-compatible interface; single entry point enforced by AR-5',
    securityReview: 'Tenant-scoped; role permissions cannot override unsubscribed modules',
    a1ReviewDecision: 'APPROVED_TECHNICAL',
    productOwnerApproval: 'PENDING',
  },
  {
    contractId: 'CON-003',
    name: 'IPluginSandboxContract',
    version: '1.0.0',
    sourceFile: 'packages/domain-contracts/src/index.ts',
    owner: 'A10',
    consumerDomains: ['plugins', 'tenancy', 'billing'],
    schemaValidation: 'Implemented by PluginSandboxExecutor; verified by AR-3 test',
    compatibilityPolicy: 'SemVer manifestVersion; capability allowlist',
    securityReview: 'directDatabaseAccess=false enforced; SSRF private-network block active',
    a1ReviewDecision: 'APPROVED_TECHNICAL',
    productOwnerApproval: 'PENDING',
  },
  {
    contractId: 'CON-004',
    name: 'IDomainEventEnvelope & IEventBusContract',
    version: '1.0.0',
    sourceFile: 'packages/domain-contracts/src/index.ts',
    owner: 'A6',
    consumerDomains: ['notifications', 'workflow', 'documents', 'audit'],
    schemaValidation: 'TypeScript template literal eventName + idempotencyKey',
    compatibilityPolicy: 'SchemaVersioned additive payloads; DLQ policy required',
    securityReview: 'TenantId and correlationId mandatory on every event envelope',
    a1ReviewDecision: 'APPROVED_TECHNICAL',
    productOwnerApproval: 'PENDING',
  },
  {
    contractId: 'CON-005',
    name: 'IAuditEvidenceRecord',
    version: '1.0.0',
    sourceFile: 'packages/domain-contracts/src/index.ts',
    owner: 'A9',
    consumerDomains: ['audit', 'identity', 'tax', 'billing', 'workflow', 'documents'],
    schemaValidation: 'Validated at persistence by SqlitePlatformStore.appendAudit + SHA-256 chain',
    compatibilityPolicy: 'Append-only immutable schema; no destructive column drops',
    securityReview: 'Immutable DELETE/UPDATE triggers + cryptographic chain verification',
    a1ReviewDecision: 'APPROVED_TECHNICAL',
    productOwnerApproval: 'PENDING',
  },
  {
    contractId: 'CON-006',
    name: 'DOMAIN_OWNERSHIP_REGISTRY',
    version: '1.0.0',
    sourceFile: 'packages/domain-contracts/src/index.ts',
    owner: 'A3',
    consumerDomains: ['identity', 'tenancy', 'audit', 'entitlements', 'client', 'tax', 'advisory', 'billing', 'workflow', 'documents', 'plugins', 'reporting', 'notifications'],
    schemaValidation: 'Verified 13/13 coverage by verify-stage03-architecture.ts & verify-stage02-traceability.ts',
    compatibilityPolicy: 'Single owner per domain; cross-domain access via contracts only',
    securityReview: 'Prevents overlapping entity ownership and circular dependencies (AR-1)',
    a1ReviewDecision: 'APPROVED_TECHNICAL',
    productOwnerApproval: 'PENDING',
  },
];

export interface EntityDataOwnershipSpec {
  entityName: string;
  owningDomain: DomainId;
  authoritativeStorage: string;
  owningService: string;
  authorizedReaders: string[];
  authorizedWriters: string[];
  tenantIsolation: string;
  dataClassification: 'PUBLIC' | 'INTERNAL' | 'CONFIDENTIAL_PII' | 'RESTRICTED_FINANCIAL_TAX';
  retentionResponsibility: string;
  crossDomainAccessMechanism: string;
}

export const STAGE03_API_CONTRACT_STANDARD = {
  standardId: 'STD-API-001',
  version: '1.0.0',
  status: 'VERIFIED_TECHNICAL' as const,
  sourceReferences: [
    'apps/api/src/common/responses/api-response.builder.ts',
    'apps/api/src/common/dto/pagination-query.dto.ts',
    'apps/api/src/common/middleware/auth-rate-limit.middleware.ts',
    'apps/api/src/modules/e2e/e2e.router.ts',
  ],
  versioning: 'URI-path major versioning (/api/v1/*); breaking changes require /api/v2/*.',
  authentication: 'RS256 Bearer JWT in Authorization header (in-memory on SPA) + HttpOnly rotated refresh cookie.',
  authorization: 'Backend requireE2EAuth + requirePerm() + RbacPermissionEngine + 403 READ_ONLY_ROLE verb guard.',
  errorResponseFormat: 'Standardized ApiErrorResponseEnvelope ({ success: false, error: { code, message, details? }, meta: { requestId, correlationId, statusCode, timestamp, locale } }) with EN/AR localization.',
  pagination: 'parsePaginationQuery() enforcing page >= 1, 1 <= limit <= 100 (capped at 100), sortBy/sortOrder, and PaginationMeta.',
  idempotency: 'Idempotency-Key header enforced on transaction/journal/notification mutations; replay returns cached outcome.',
  rateLimiting: 'createAuthRateLimiter() sliding-window per-IP and per-account limits on login, bootstrap, refresh, and demo switching.',
  requestValidation: 'Strict payload validation (400 VALIDATION_ERROR), decimalToMinor integer money conversion, magic-byte file verification.',
  backwardCompatibility: 'Additive-only response fields within /api/v1/*; never remove or rename existing contract fields.',
  deprecationPolicy: 'Minimum 90-day Sunset + Deprecation HTTP header notice before retiring any /api/v1/* endpoint.',
};

export const STAGE03_ENTITY_DATA_OWNERSHIP: EntityDataOwnershipSpec[] = [
  { entityName: 'e2e_users', owningDomain: 'identity', authoritativeStorage: 'SQLite / PG16 users', owningService: 'e2e.router (Auth)', authorizedReaders: ['identity', 'tenancy', 'audit'], authorizedWriters: ['identity'], tenantIsolation: 'Global auth-plane with tenant membership join', dataClassification: 'CONFIDENTIAL_PII', retentionResponsibility: 'Identity / Security (A5)', crossDomainAccessMechanism: 'Auth me / RBAC lookup contract' },
  { entityName: 'e2e_sessions', owningDomain: 'identity', authoritativeStorage: 'SQLite / PG16 sessions', owningService: 'e2e.router (Auth)', authorizedReaders: ['identity'], authorizedWriters: ['identity'], tenantIsolation: 'tenant_id + user_id', dataClassification: 'RESTRICTED_FINANCIAL_TAX', retentionResponsibility: 'Identity (A5)', crossDomainAccessMechanism: 'requireE2EAuth middleware only' },
  { entityName: 'e2e_refresh_tokens', owningDomain: 'identity', authoritativeStorage: 'SQLite / PG16 refresh_tokens', owningService: 'e2e.router (Auth)', authorizedReaders: ['identity'], authorizedWriters: ['identity'], tenantIsolation: 'tenant_id + family_id', dataClassification: 'RESTRICTED_FINANCIAL_TAX', retentionResponsibility: 'Identity (A5)', crossDomainAccessMechanism: 'Auth refresh rotation only' },
  { entityName: 'e2e_tenants', owningDomain: 'tenancy', authoritativeStorage: 'SQLite / PG16 tenants', owningService: 'organizations.router', authorizedReaders: ['tenancy', 'entitlements', 'identity'], authorizedWriters: ['tenancy'], tenantIsolation: 'Self-scoped by id = tenant_id (PG16 FORCE RLS)', dataClassification: 'CONFIDENTIAL_PII', retentionResponsibility: 'Tenancy (A5)', crossDomainAccessMechanism: 'organizations.router API' },
  { entityName: 'e2e_companies', owningDomain: 'tenancy', authoritativeStorage: 'SQLite / PG16 companies', owningService: 'e2e.router / CompanyEntityService', authorizedReaders: ['tenancy', 'client', 'billing', 'tax'], authorizedWriters: ['tenancy'], tenantIsolation: 'tenant_id scoped + assertEntityAccess', dataClassification: 'CONFIDENTIAL_PII', retentionResponsibility: 'Tenancy (A5)', crossDomainAccessMechanism: 'Tenant-scoped service/API' },
  { entityName: 'e2e_legal_entities', owningDomain: 'tenancy', authoritativeStorage: 'SQLite / PG16 legal_entities', owningService: 'e2e.router / CompanyEntityService', authorizedReaders: ['tenancy', 'tax', 'billing', 'reporting'], authorizedWriters: ['tenancy'], tenantIsolation: 'tenant_id + country_code + ethical wall', dataClassification: 'CONFIDENTIAL_PII', retentionResponsibility: 'Tenancy (A5)', crossDomainAccessMechanism: 'assertEntityAccess()' },
  { entityName: 'e2e_clients', owningDomain: 'client', authoritativeStorage: 'SQLite / PG16 clients', owningService: 'operations.router', authorizedReaders: ['client', 'workflow', 'billing', 'tax'], authorizedWriters: ['client'], tenantIsolation: 'tenant_id + ethical wall clientScope', dataClassification: 'CONFIDENTIAL_PII', retentionResponsibility: 'Client Ops (A6)', crossDomainAccessMechanism: 'operations.router / RbacPermissionEngine' },
  { entityName: 'e2e_engagements', owningDomain: 'client', authoritativeStorage: 'SQLite / PG16 engagements', owningService: 'operations.router', authorizedReaders: ['client', 'workflow', 'billing'], authorizedWriters: ['client'], tenantIsolation: 'tenant_id + engagement assignment', dataClassification: 'CONFIDENTIAL_PII', retentionResponsibility: 'Client Ops (A6)', crossDomainAccessMechanism: 'operations.router API' },
  { entityName: 'e2e_documents', owningDomain: 'documents', authoritativeStorage: 'SQLite / PG16 documents + AES-256-GCM vault', owningService: 'enterprise.router (Vault)', authorizedReaders: ['documents', 'tax', 'audit'], authorizedWriters: ['documents'], tenantIsolation: 'tenant_id + entity_id + legal_hold', dataClassification: 'RESTRICTED_FINANCIAL_TAX', retentionResponsibility: 'Documents (A10) — 10-year hold', crossDomainAccessMechanism: 'Vault read API with SHA-256 verification' },
  { entityName: 'e2e_consultancy_invoices', owningDomain: 'billing', authoritativeStorage: 'SQLite / PG16 invoices', owningService: 'operations.router / AccountingEngine', authorizedReaders: ['billing', 'reporting', 'audit'], authorizedWriters: ['billing'], tenantIsolation: 'tenant_id + entity_id', dataClassification: 'RESTRICTED_FINANCIAL_TAX', retentionResponsibility: 'Finance (A12) — 10 years', crossDomainAccessMechanism: 'FinancialSummaryService' },
  { entityName: 'e2e_journals', owningDomain: 'billing', authoritativeStorage: 'SQLite / PG16 journal_entries', owningService: 'AccountingEngine / enterprise.router', authorizedReaders: ['billing', 'reporting', 'audit'], authorizedWriters: ['billing'], tenantIsolation: 'tenant_id + period_lock + SoD', dataClassification: 'RESTRICTED_FINANCIAL_TAX', retentionResponsibility: 'Finance (A12) — 10 years', crossDomainAccessMechanism: 'Read-only TB/BS/Summary queries' },
  { entityName: 'e2e_tax_assessments', owningDomain: 'tax', authoritativeStorage: 'SQLite / PG16 tax_assessments', owningService: 'enterprise.router / TaxEngine', authorizedReaders: ['tax', 'reporting', 'audit'], authorizedWriters: ['tax'], tenantIsolation: 'tenant_id + country_code + SoD', dataClassification: 'RESTRICTED_FINANCIAL_TAX', retentionResponsibility: 'Tax (A8) — 10 years', crossDomainAccessMechanism: 'Tax assessment API' },
  { entityName: 'governed_tax_rules', owningDomain: 'tax', authoritativeStorage: 'SQLite / PG16 governed_tax_rules (007)', owningService: 'TaxRuleGovernanceService', authorizedReaders: ['tax', 'advisory', 'reporting'], authorizedWriters: ['tax'], tenantIsolation: 'tenant_id + country_code + SoD', dataClassification: 'INTERNAL', retentionResponsibility: 'Tax Governance (A8)', crossDomainAccessMechanism: 'IJurisdictionRulePack (CON-001)' },
  { entityName: 'e2e_compliance_obligations', owningDomain: 'tax', authoritativeStorage: 'SQLite / PG16 compliance_obligations', owningService: 'enterprise.router', authorizedReaders: ['tax', 'workflow', 'reporting'], authorizedWriters: ['tax'], tenantIsolation: 'tenant_id + entity_id', dataClassification: 'RESTRICTED_FINANCIAL_TAX', retentionResponsibility: 'Tax Compliance (A8)', crossDomainAccessMechanism: 'Compliance calendar API' },
  { entityName: 'e2e_workflows', owningDomain: 'workflow', authoritativeStorage: 'SQLite / PG16 workflows', owningService: 'enterprise.router / WorkflowEngine', authorizedReaders: ['workflow', 'audit', 'reporting'], authorizedWriters: ['workflow'], tenantIsolation: 'tenant_id + SoD', dataClassification: 'INTERNAL', retentionResponsibility: 'Workflow (A6)', crossDomainAccessMechanism: 'Workflow decision API' },
  { entityName: 'e2e_audit_logs', owningDomain: 'audit', authoritativeStorage: 'SQLite / PG16 audit_logs (immutable triggers)', owningService: 'SqlitePlatformStore.appendAudit', authorizedReaders: ['audit'], authorizedWriters: ['audit'], tenantIsolation: 'tenant_id + SHA-256 prev_hash chain', dataClassification: 'RESTRICTED_FINANCIAL_TAX', retentionResponsibility: 'Audit (A9) — 10-year immutable', crossDomainAccessMechanism: 'IAuditEvidenceRecord (CON-005)' },
  { entityName: 'e2e_notifications', owningDomain: 'notifications', authoritativeStorage: 'SQLite / PG16 notifications', owningService: 'operations.router', authorizedReaders: ['notifications'], authorizedWriters: ['notifications'], tenantIsolation: 'tenant_id + user_id scope', dataClassification: 'INTERNAL', retentionResponsibility: 'Notifications (A10)', crossDomainAccessMechanism: 'IDomainEventEnvelope (CON-004)' },
  { entityName: 'e2e_integrations', owningDomain: 'plugins', authoritativeStorage: 'SQLite / PG16 integrations', owningService: 'PluginLifecycleService / Sandbox', authorizedReaders: ['plugins', 'tenancy'], authorizedWriters: ['plugins'], tenantIsolation: 'tenant_id + zero direct DB from plugin', dataClassification: 'CONFIDENTIAL_PII', retentionResponsibility: 'Plugins (A10)', crossDomainAccessMechanism: 'IPluginSandboxContract (CON-003)' },
  { entityName: 'rbac_tenant_module_subscriptions', owningDomain: 'entitlements', authoritativeStorage: 'SQLite / PG16 rbac_tenant_module_subscriptions', owningService: 'EntitlementService', authorizedReaders: ['entitlements', 'identity'], authorizedWriters: ['entitlements'], tenantIsolation: 'tenant_id scoped', dataClassification: 'INTERNAL', retentionResponsibility: 'Entitlements (A12)', crossDomainAccessMechanism: 'IEntitlementService (CON-002)' },
  { entityName: 'e2e_ai_operation_logs', owningDomain: 'advisory', authoritativeStorage: 'SQLite / PG16 ai_operation_logs', owningService: 'GeminiIntelligenceService', authorizedReaders: ['audit', 'advisory'], authorizedWriters: ['advisory'], tenantIsolation: 'tenant_id + audit.read gate', dataClassification: 'CONFIDENTIAL_PII', retentionResponsibility: 'Advisory / AI (A8)', crossDomainAccessMechanism: 'AI logs API (audit.read)' },
  { entityName: 'e2e_reports', owningDomain: 'reporting', authoritativeStorage: 'SQLite / PG16 reports + SHA-256 export checksums', owningService: 'ReportingEngine / enterprise.router', authorizedReaders: ['reporting', 'audit', 'tax'], authorizedWriters: ['reporting'], tenantIsolation: 'tenant_id + entity_id + ethical wall', dataClassification: 'RESTRICTED_FINANCIAL_TAX', retentionResponsibility: 'Reporting (A6) — 10 years', crossDomainAccessMechanism: 'Reports generate/export API' },
];

export const PRODUCT_OWNER_ESCALATION_B15 = {
  blockerId: 'B15',
  severity: 'CRITICAL' as const,
  status: 'BLOCKED_NO_NAMED_PO' as const,
  namedProductOwner: null as string | null,
  delegatedDecisionAuthority: null as string | null,
  approvalScope: ['Stage 02 MVP Scope (B1)', 'Commercial Policy (B6)', 'NFR/SLO Commitments (B8)', 'ADR Registry (B9)', 'Stage 03 Architecture (B11)', 'Six Shared Contracts (B12)'],
  approvalChannel: 'Recorded formal signoff in STAGE03_ROUND2_GOVERNANCE_PACKAGE.md / PO Decision Log',
  effectiveDate: null as string | null,
  escalatedTo: 'Programme Leadership',
};

export const STAGE03_APPROVAL_PACKAGE = {
  stage: 'Stage 03 — Target Architecture & Engineering Standards',
  version: '2.0.0-rc1',
  technicalStatus: 'VERIFIED_AR1_TO_AR7',
  productOwnerApproval: 'PENDING' as 'PENDING' | 'APPROVED' | 'APPROVED_WITH_CONDITIONS' | 'REJECTED',
  approvedBy: null as string | null,
  approvedDate: null as string | null,
  notes: 'Pending explicit Product Owner signoff on B1, B6, B8, B11, and B12.',
};
