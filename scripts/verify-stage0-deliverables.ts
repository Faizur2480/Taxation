/**
 * Executable verification suite for Stage 0 Decisions 03 & 04 working modules.
 * Run with: npx tsx scripts/verify-stage0-deliverables.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  ADR_014_SPEC,
  ADR_015_SPEC,
  ADR_NUMBERING_POLICY,
  CONTROL_PLANE_FIELD_CLASSIFICATIONS,
  ControlPlaneRoutingRegistry,
  DisabledAiProvider,
  canStartStage4ShadowReconciliation,
  canTransferCrossBorder,
  evaluateAiOperationGate,
  evaluateExternalAiEgress,
  executeCoreTaxWorkflowWithAiIsolated,
  isRuleStatutorilyCertified,
  validateAdr015Config,
  validateBillingCounterPayload,
  validateCellDeploymentSpec,
  validateConsolidatedReportingRequest,
  validateDecision05Deliverables,
  validateKsaActivity,
  validateMigrationReadiness,
  validateOpsTelemetryPayload,
  validateStage0Suite,
  verifyCellBoundAiServiceAuth,
} from '../packages/stage0-governance/src/index.ts';

let passed = 0;
let failed = 0;

function assert(name: string, condition: boolean, detail?: string): void {
  if (condition) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.error(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

async function main() {
  console.log('\n=== Stage 0 Deliverables Verification (Decisions 03 & 04) ===\n');

  // 1. Cross-reference & ADR numbering validation
  const suite = validateStage0Suite();
  assert('Suite cross-reference & numbering check passes', suite.ok, suite.errors.join('; '));
  assert('ADR-014 remains DRAFT (not auto-ACCEPTED)', ADR_014_SPEC.status === 'DRAFT');
  assert('ADR-015 remains DRAFT (not auto-ACCEPTED)', ADR_015_SPEC.status === 'DRAFT');
  assert(
    'Existing ADR-013 artifact preserved in repo',
    fs.existsSync(path.resolve(process.cwd(), ADR_NUMBERING_POLICY.preservedExistingAdr013.artifactPath)),
  );
  assert(
    'Migration 007 referencing ADR-013 preserved in repo',
    fs.existsSync(path.resolve(process.cwd(), ADR_NUMBERING_POLICY.preservedExistingAdr013.referencedBy)),
  );

  // 2. Data classification & telemetry scrubbing (CORR-01, OQ-03-04)
  const classifiedFields = new Set(CONTROL_PLANE_FIELD_CLASSIFICATIONS.map((f) => f.fieldName));
  for (const field of ['tenant_slug', 'cell_base_url', 'auth_metadata', 'rule_pack_pins']) {
    assert(`CORR-01 field '${field}' explicitly classified`, classifiedFields.has(field));
  }
  assert(
    'Valid billing counter accepted',
    validateBillingCounterPayload({
      tenant_id: '11111111-2222-3333-4444-555555555555',
      sku: 'ai.ocr',
      count: 42,
      period: '2026-12',
    }).ok,
  );
  assert(
    'Billing counter rejects extra tax_amount field',
    !validateBillingCounterPayload({
      tenant_id: '11111111-2222-3333-4444-555555555555',
      sku: 'ai.ocr',
      count: 42,
      period: '2026-12',
      tax_amount: 1000,
    }).ok,
  );
  assert(
    'Unattributed ops telemetry accepts clean metrics',
    validateOpsTelemetryPayload({ uptime_pct: 99.95, p95_ms: 140, error_rate: 0.001 }).ok,
  );
  assert(
    'Ops telemetry rejects tenant_id and sql_query',
    !validateOpsTelemetryPayload({ tenant_id: 'abc', sql_query: 'SELECT *' }).ok,
  );
  assert(
    'C1 cross-border blocked without legal approval',
    !canTransferCrossBorder('C1', 'AE', 'CONSOLIDATED_AGGREGATION', []).allowed,
  );
  assert(
    'C1 cross-border allowed with documented legal approval',
    canTransferCrossBorder('C1', 'AE', 'CONSOLIDATED_AGGREGATION', [
      { jurisdiction: 'AE', purpose: 'CONSOLIDATED_AGGREGATION', approved: true, legalRefId: 'LEG-AE-001' },
    ]).allowed,
  );

  // 3. ADR-014 Country-cell rules & migration safety (Option B, CORR-04)
  const aeCell = {
    cellId: 'cell-ae-prod',
    tier: 'DEDICATED' as const,
    jurisdictions: ['AE' as const],
    isolatedPostgresDb: true,
    countryKmsKeys: true,
    isolatedObjectStorage: true,
    isolatedBackups: true,
    isolatedAuditVault: true,
    forceRlsEnabled: true,
    commonCodebaseOnly: true,
    stageGateUnlocked: true,
  };
  assert('Dedicated AE cell passes Option B rules', validateCellDeploymentSpec(aeCell, false, []).ok);
  assert(
    'SA cell blocked before UAE Stage 5 ACCEPTED',
    !validateCellDeploymentSpec({ ...aeCell, cellId: 'cell-sa-prod', jurisdictions: ['SA'] }, false, []).ok,
  );
  assert(
    'Shared cell for OM/QA blocked without legal approvals',
    !validateCellDeploymentSpec(
      { ...aeCell, cellId: 'cell-gcc-shared', tier: 'SHARED', jurisdictions: ['OM', 'QA'] },
      true,
      [],
    ).ok,
  );
  assert(
    'Cross-border consolidated reporting blocked without legal approval',
    !validateConsolidatedReportingRequest({
      sourceJurisdictions: ['SA'],
      targetJurisdiction: 'AE',
      isEphemeralPullOnly: true,
      persistsForeignLedgerCopy: false,
      usesCrossCellDatabaseJoin: false,
      legalApprovals: [],
    }).allowed,
  );
  assert(
    'Consolidated reporting rejects cross-cell DB joins',
    !validateConsolidatedReportingRequest({
      sourceJurisdictions: ['AE'],
      targetJurisdiction: 'AE',
      isEphemeralPullOnly: true,
      persistsForeignLedgerCopy: false,
      usesCrossCellDatabaseJoin: true,
      legalApprovals: [],
    }).allowed,
  );
  assert(
    'CORR-04 live migration cutover blocked when audit hash mismatches',
    !validateMigrationReadiness(
      {
        migrationId: 'mig-01',
        tenantId: 't-1',
        legalEntityId: 'le-om-1',
        jurisdiction: 'OM',
        sourceCellId: 'cell-gcc-shared',
        targetCellId: 'cell-om-ded',
        snapshotWatermark: 'lsn:0/1A2B',
        sourceRowCount: 100,
        targetRowCount: 100,
        sourceAuditChainHash: 'aaa',
        targetAuditChainHash: 'bbb',
        rollbackWindowHours: 48,
        stagingRehearsalPassed: true,
        sourceRetentionUntilCutoverVerified: true,
        cryptoShreddingPlanRecorded: true,
      },
      'LIVE_CUTOVER',
    ).ok,
  );

  // 4. Control-plane routing & JWT cell binding (CORR-02, CORR-03)
  const router = new ControlPlaneRoutingRegistry();
  const tenantId = '11111111-2222-3333-4444-555555555555';
  router.registerBinding({
    tenantId,
    legalEntityId: 'le-ae-1',
    jurisdictionCode: 'AE',
    cellId: 'cell-ae-prod',
    cellBaseUrl: 'https://ae.internal.example',
    deploymentTier: 'DEDICATED',
    routingStatus: 'ACTIVE',
    routingVersion: 1,
    trustedKid: 'kid-ae-1',
  });
  router.registerBinding({
    tenantId,
    legalEntityId: 'le-sa-1',
    jurisdictionCode: 'SA',
    cellId: 'cell-sa-prod',
    cellBaseUrl: 'https://sa.internal.example',
    deploymentTier: 'DEDICATED',
    routingStatus: 'ACTIVE',
    routingVersion: 1,
    trustedKid: 'kid-sa-1',
  });
  assert(
    'OQ-03-02 global tenant resolves across multiple entity cells',
    router.getCellsForTenant(tenantId).length === 2,
  );
  assert(
    'CORR-03 rejects spoofed client cell_id header',
    router.verifyRequestAtCell({
      serverConfig: { cellId: 'cell-ae-prod', jurisdictionCodes: ['AE'], trustedKids: ['kid-ae-1'] },
      verifiedClaims: {
        sub: 'u-1',
        tenant_id: tenantId,
        cell_id: 'cell-ae-prod',
        legal_entity_ids: ['le-ae-1'],
        jurisdiction_scope: ['AE'],
        routing_version: 1,
        kid: 'kid-ae-1',
        exp: 2000,
      },
      requestedLegalEntityId: 'le-ae-1',
      requestedJurisdiction: 'AE',
      nowEpochSeconds: 1000,
      clientSuppliedCellIdHeader: 'cell-sa-prod',
    }).errorCode === 'CLIENT_CELL_OVERRIDE_REJECTED',
  );
  assert(
    'CORR-03 rejects cross-cell JWT token mismatch',
    router.verifyRequestAtCell({
      serverConfig: { cellId: 'cell-ae-prod', jurisdictionCodes: ['AE'], trustedKids: ['kid-ae-1'] },
      verifiedClaims: {
        sub: 'u-1',
        tenant_id: tenantId,
        cell_id: 'cell-sa-prod',
        legal_entity_ids: ['le-ae-1'],
        jurisdiction_scope: ['AE'],
        routing_version: 1,
        kid: 'kid-ae-1',
        exp: 2000,
      },
      requestedLegalEntityId: 'le-ae-1',
      requestedJurisdiction: 'AE',
      nowEpochSeconds: 1000,
    }).errorCode === 'CELL_MISMATCH',
  );
  assert(
    'Valid JWT binds pg session tenant + jurisdiction',
    router.verifyRequestAtCell({
      serverConfig: { cellId: 'cell-ae-prod', jurisdictionCodes: ['AE'], trustedKids: ['kid-ae-1'] },
      verifiedClaims: {
        sub: 'u-1',
        tenant_id: tenantId,
        cell_id: 'cell-ae-prod',
        legal_entity_ids: ['le-ae-1'],
        jurisdiction_scope: ['AE'],
        routing_version: 1,
        kid: 'kid-ae-1',
        exp: 2000,
      },
      requestedLegalEntityId: 'le-ae-1',
      requestedJurisdiction: 'AE',
      nowEpochSeconds: 1000,
    }).pgSessionBindings?.appCurrentJurisdiction === 'AE',
  );
  router.cutoverEntityCell({
    tenantId,
    legalEntityId: 'le-ae-1',
    jurisdictionCode: 'AE',
    newCellId: 'cell-ae-prod-v2',
    newCellBaseUrl: 'https://ae2.internal.example',
    newDeploymentTier: 'DEDICATED',
    newTrustedKid: 'kid-ae-2',
  });
  assert(
    'Cutover bumps routingVersion and invalidates stale JWT',
    router.verifyRequestAtCell({
      serverConfig: { cellId: 'cell-ae-prod-v2', jurisdictionCodes: ['AE'], trustedKids: ['kid-ae-2'] },
      verifiedClaims: {
        sub: 'u-1',
        tenant_id: tenantId,
        cell_id: 'cell-ae-prod-v2',
        legal_entity_ids: ['le-ae-1'],
        jurisdiction_scope: ['AE'],
        routing_version: 1,
        kid: 'kid-ae-2',
        exp: 2000,
      },
      requestedLegalEntityId: 'le-ae-1',
      requestedJurisdiction: 'AE',
      nowEpochSeconds: 1000,
    }).errorCode === 'STALE_ROUTING_VERSION',
  );

  // 5. ADR-015 & AI security isolation (CORR-05, CORR-06, OQ-04-01..03)
  assert(
    'UAE launch AI-OFF config passes ADR-015',
    validateAdr015Config({
      uaeLaunchMode: true,
      enableOcr: false,
      enableDocIntel: false,
      enableRag: false,
      coreTaxImportsAiService: false,
      autonomousFilingEnabled: false,
      humanReviewRequired: true,
      externalProvidersEnabledByDefault: [],
      coreDbHasForeignKeyToAiTables: false,
    }).ok,
  );
  assert(
    'ADR-015 rejects enabling OCR at UAE commercial launch',
    !validateAdr015Config({
      uaeLaunchMode: true,
      enableOcr: true,
      enableDocIntel: false,
      enableRag: false,
      coreTaxImportsAiService: false,
      autonomousFilingEnabled: false,
      humanReviewRequired: true,
      externalProvidersEnabledByDefault: [],
      coreDbHasForeignKeyToAiTables: false,
    }).ok,
  );
  const disabledProvider = new DisabledAiProvider();
  const ocrFallback = await disabledProvider.extractDocument();
  assert('DisabledAiProvider falls back to MANUAL_ENTRY with autonomousFilingAllowed=false', ocrFallback.fallbackMode === 'MANUAL_ENTRY' && ocrFallback.autonomousFilingAllowed === false);

  assert(
    'CORR-05 rejects legacy static AI_SERVICE_INTERNAL_TOKEN',
    verifyCellBoundAiServiceAuth({
      assertion: {
        authScheme: 'LEGACY_STATIC_TOKEN',
        serviceId: 'api',
        cellId: 'cell-ae-prod',
        tenantId,
        scopes: ['ai.rag'],
        issuedAtEpoch: 1000,
        expiresAtEpoch: 1100,
      },
      expectedCellId: 'cell-ae-prod',
      requiredCapability: 'ai.rag',
      nowEpoch: 1050,
    }).errorCode === 'LEGACY_STATIC_TOKEN_REJECTED',
  );
  assert(
    'CORR-05 accepts short-lived cell-bound JWT service auth',
    verifyCellBoundAiServiceAuth({
      assertion: {
        authScheme: 'CELL_BOUND_JWT',
        serviceId: 'api-ae',
        cellId: 'cell-ae-prod',
        tenantId,
        scopes: ['ai.rag'],
        issuedAtEpoch: 1000,
        expiresAtEpoch: 1200,
      },
      expectedCellId: 'cell-ae-prod',
      requiredCapability: 'ai.rag',
      nowEpoch: 1050,
    }).ok,
  );
  assert(
    'OQ-04-02 blocks unredacted external AI egress',
    !evaluateExternalAiEgress({
      providerId: 'ext-llm',
      jurisdiction: 'AE',
      containsUnredactedC1ToC3: true,
      redactionVerified: false,
      dpaApproved: true,
      securityPrivacyApproved: true,
      residencyApprovals: [{ jurisdiction: 'AE', purpose: 'EXTERNAL_AI', approved: true, legalRefId: 'LEG-AI-1' }],
    }).allowed,
  );
  const quotaResp = evaluateAiOperationGate({
    capability: 'ai.ocr',
    entitled: true,
    usedCount: 100,
    limitCount: 100,
    aiServiceHealthy: true,
    featureEnabled: true,
  });
  assert(
    'OQ-04-03 returns 429 AI_QUOTA_EXCEEDED without blocking core workflows',
    quotaResp.httpStatus === 429 &&
      quotaResp.errorCode === 'AI_QUOTA_EXCEEDED' &&
      quotaResp.blocksCoreWorkflows === false &&
      quotaResp.fallback === 'MANUAL_ENTRY',
  );
  const coreTaxRes = executeCoreTaxWorkflowWithAiIsolated(
    {
      capability: 'ai.ocr',
      entitled: false,
      usedCount: 999,
      limitCount: 0,
      aiServiceHealthy: false,
      featureEnabled: false,
    },
    () => ({ netVatAedMinor: 500 }),
  );
  assert(
    'CORR-06 core tax calculation succeeds with AI disabled, unentitled, over-quota, and unhealthy',
    coreTaxRes.ok && coreTaxRes.result.netVatAedMinor === 500 && coreTaxRes.manualEntryAvailable,
  );

  // 6. Decision 05: UAE/KSA Tax SME appointments & pilot timing
  const d05 = validateDecision05Deliverables();
  assert('Decision 05 deliverables keep pending placeholders with no invented names', d05.ok, d05.errors.join('; '));
  assert(
    'Decision 05 rejects seeded CERTIFIED_LAUNCH label without independent SME signature',
    !isRuleStatutorilyCertified({
      rulePackId: 'AE_FTA_v2026',
      jurisdiction: 'AE',
      seededStatusLabel: 'CERTIFIED_LAUNCH',
      officialFtaSources: ['FTA Law 8/2017'],
      legislationEffectiveDates: ['2018-01-01'],
      calculationRulesVerified: true,
      goldenTestVectorsVerified: true,
      exceptionsAndAssumptionsDocumented: true,
      independentSmeSigned: false,
      smeSignatureRef: null,
      authorId: 'author-1',
      approverId: 'approver-2',
    }).certified,
  );
  assert(
    'Decision 05 enforces SoD on statutory rule certification',
    !isRuleStatutorilyCertified({
      rulePackId: 'AE_FTA_v2026',
      jurisdiction: 'AE',
      seededStatusLabel: 'CERTIFIED_LAUNCH',
      officialFtaSources: ['FTA Law 8/2017'],
      legislationEffectiveDates: ['2018-01-01'],
      calculationRulesVerified: true,
      goldenTestVectorsVerified: true,
      exceptionsAndAssumptionsDocumented: true,
      independentSmeSigned: true,
      smeSignatureRef: 'SME-REF-1',
      authorId: 'same-user',
      approverId: 'same-user',
    }).certified,
  );
  assert(
    'Decision 05 blocks Stage 4 shadow reconciliation before Stage 3 ACCEPTED',
    !canStartStage4ShadowReconciliation({
      stage3Accepted: false,
      pilotAgreementSigned: true,
      dpaSigned: true,
      nonAutonomousDisclaimerSigned: true,
      requestedAutonomousFiling: false,
    }).allowed,
  );
  assert(
    'Decision 05 blocks autonomous filing even with Stage 3 ACCEPTED & signed agreements',
    !canStartStage4ShadowReconciliation({
      stage3Accepted: true,
      pilotAgreementSigned: true,
      dpaSigned: true,
      nonAutonomousDisclaimerSigned: true,
      requestedAutonomousFiling: true,
    }).allowed,
  );
  assert(
    'Decision 05 allows KSA discovery-only activities during UAE Stages 4-5',
    validateKsaActivity('HOSTING_RESEARCH', false).allowed,
  );
  assert(
    'Decision 05 blocks KSA infrastructure/code/migration before UAE Stage 5 ACCEPTED',
    !validateKsaActivity('INFRASTRUCTURE_PROVISIONING', false).allowed &&
      !validateKsaActivity('TAX_RULE_IMPLEMENTATION', false).allowed &&
      !validateKsaActivity('API_IMPLEMENTATION', false).allowed &&
      !validateKsaActivity('DATABASE_OR_MIGRATION', false).allowed &&
      !validateKsaActivity('PRODUCTION_SERVICE_DEPLOYMENT', false).allowed,
  );

  console.log(`\nSummary: ${passed} PASSED, ${failed} FAILED`);
  console.log('ADR Statuses:', JSON.stringify(suite.adrStatuses));
  console.log('Approval Tracks:', JSON.stringify(suite.approvalTrackSummary));

  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
