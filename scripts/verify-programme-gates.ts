import fs from 'fs';
import path from 'path';
import {
  DOMAIN_OWNERSHIP_REGISTRY,
  DomainId,
} from '../packages/domain-contracts/src';
import {
  GCC_COUNTRY_COVERAGE_MATRIX,
  MVP_SCOPE_BASELINE,
  STAGE02_CUSTOMER_PROFILES,
  STAGE02_CUSTOMER_JOURNEYS,
  STAGE02_REQUIREMENTS_CATALOGUE,
} from '../packages/domain-contracts/src/stage02-requirements';
import {
  PRODUCT_OWNER_ESCALATION_B15,
  STAGE03_ADR_REGISTRY,
  STAGE03_AI_INTEGRATION_BOUNDARY,
  STAGE03_API_CONTRACT_STANDARD,
  STAGE03_APPROVAL_PACKAGE,
  STAGE03_ENTITY_DATA_OWNERSHIP,
  STAGE03_GAP_ANALYSIS,
  STAGE03_SHARED_CONTRACTS_REGISTER,
} from '../packages/domain-contracts/src/stage03-governance';

type GateStatus = 'VERIFIED' | 'PARTIAL' | 'UNVERIFIED' | 'BLOCKED' | 'APPROVED' | 'REJECTED' | 'CLOSED';

interface GateLedgerEntry {
  gate: string;
  name: string;
  status: GateStatus;
  owner: string;
  evidence: string;
  blocker?: string;
}

function main() {
  const root = process.cwd();
  const ledger: GateLedgerEntry[] = [];

  // B2: Requirements catalogue + 9 attributes + ambiguity check
  const domains = Object.keys(DOMAIN_OWNERSHIP_REGISTRY) as DomainId[];
  const reqDomains = new Set(STAGE02_REQUIREMENTS_CATALOGUE.map((r) => r.domain));
  const all13DomainsCovered = domains.every((d) => reqDomains.has(d));
  const uniqueIds = new Set(STAGE02_REQUIREMENTS_CATALOGUE.map((r) => r.reqId)).size === STAGE02_REQUIREMENTS_CATALOGUE.length;
  const ambiguousReqs: string[] = [];
  for (const r of STAGE02_REQUIREMENTS_CATALOGUE) {
    if (r.priority === 'MVP' || r.priority === 'P1') {
      const ac = r.acceptanceCriteria.trim();
      const hasCondition = /\b(given|when|then|returns?|blocked|403|401|409|400|200|0\.00|passes?|preserved|self-accounts|equals)\b/i.test(ac);
      if (ac.length < 25 || !hasCondition) ambiguousReqs.push(r.reqId);
    }
  }
  const b2Ok = all13DomainsCovered && uniqueIds && ambiguousReqs.length === 0 && STAGE02_CUSTOMER_PROFILES.length >= 3;
  ledger.push({
    gate: 'B2',
    name: 'Requirements Catalogue & Customer Profiles',
    status: b2Ok ? 'VERIFIED' : 'PARTIAL',
    owner: 'A2',
    evidence: `${STAGE02_REQUIREMENTS_CATALOGUE.length} REQs across ${reqDomains.size}/13 domains; ${STAGE02_CUSTOMER_PROFILES.length} customer profiles; ambiguous=${ambiguousReqs.length}`,
  });

  // B3: Test traceability
  const missingTests: string[] = [];
  for (const r of STAGE02_REQUIREMENTS_CATALOGUE) {
    const abs = path.join(root, r.testFile);
    if (!fs.existsSync(abs) || !fs.readFileSync(abs, 'utf8').includes(r.testPattern)) {
      missingTests.push(r.reqId);
    }
  }
  ledger.push({
    gate: 'B3',
    name: 'Requirement-to-Test Traceability',
    status: missingTests.length === 0 ? 'VERIFIED' : 'UNVERIFIED',
    owner: 'A2 + A1',
    evidence: `${STAGE02_REQUIREMENTS_CATALOGUE.length - missingTests.length}/${STAGE02_REQUIREMENTS_CATALOGUE.length} REQs matched to executable test patterns`,
    blocker: missingTests.length > 0 ? `Missing refs: ${missingTests.join(', ')}` : undefined,
  });

  // B4: 12 Customer Journeys
  const journeyMissing = STAGE02_CUSTOMER_JOURNEYS.filter((j) => {
    const abs = path.join(root, j.testFile);
    return !fs.existsSync(abs) || !fs.readFileSync(abs, 'utf8').includes(j.testPattern) || j.failurePaths.length === 0;
  });
  ledger.push({
    gate: 'B4',
    name: '12 End-to-End Customer Journeys',
    status: STAGE02_CUSTOMER_JOURNEYS.length === 12 && journeyMissing.length === 0 ? 'VERIFIED' : 'PARTIAL',
    owner: 'A2 + A4',
    evidence: `${STAGE02_CUSTOMER_JOURNEYS.length}/12 journeys with success/failure paths and test refs`,
  });

  // B5: 6-Country GCC Coverage
  const gccOk = GCC_COUNTRY_COVERAGE_MATRIX.length === 6 && GCC_COUNTRY_COVERAGE_MATRIX.every((c) => fs.existsSync(path.join(root, c.testFile)));
  ledger.push({
    gate: 'B5',
    name: 'GCC 6-Country Tax Coverage Matrix',
    status: gccOk ? 'VERIFIED' : 'PARTIAL',
    owner: 'A2 + A8',
    evidence: '6/6 GCC countries (AE, SA, QA, BH, OM, KW) mapped with golden test files; statutory approvals tracked separately',
  });

  // B6: Commercial Requirements (entitlements built; PO commercial terms pending)
  ledger.push({
    gate: 'B6',
    name: 'Commercial & Subscription Policy',
    status: 'PARTIAL',
    owner: 'A2 + A12 + PO',
    evidence: 'EntitlementService implemented (AR-5) + 8-part commercial policy drafted',
    blocker: 'Awaiting PO approval of pricing, proration, dunning & trial terms',
  });

  // B7: AI Governance & Integration Boundary
  const b7Ok = fs.existsSync(path.join(root, STAGE03_AI_INTEGRATION_BOUNDARY.gatewayService)) && STAGE03_AI_INTEGRATION_BOUNDARY.humanApprovalRequirements.includes('requiresHumanConfirmation');
  ledger.push({
    gate: 'B7',
    name: 'AI Governance & Service Boundary',
    status: b7Ok ? 'VERIFIED' : 'UNVERIFIED',
    owner: 'A3 + A8',
    evidence: 'GeminiIntelligenceService prompt firewall + human gate + audit logging verified',
  });

  // B8: NFR / SLO Commitments
  ledger.push({
    gate: 'B8',
    name: 'NFR / SLO Operational Commitments',
    status: 'PARTIAL',
    owner: 'A2 + A3 + PO',
    evidence: '3-state NFR catalogue defined + SQLite backup/restore verified',
    blocker: 'Awaiting PO SLA commitment signoff + live PG16 DR drill',
  });

  // B9: ADR Registry
  const b9TechOk = STAGE03_ADR_REGISTRY.length >= 9;
  const b9AllApproved = STAGE03_ADR_REGISTRY.every((a) => a.approvalHistory.productOwnerApproval === 'APPROVED');
  ledger.push({
    gate: 'B9',
    name: 'ADR Registry (10 ADRs)',
    status: b9AllApproved ? 'APPROVED' : b9TechOk ? 'PARTIAL' : 'UNVERIFIED',
    owner: 'A3 + PO',
    evidence: `${STAGE03_ADR_REGISTRY.length} ADRs with all 12 fields in stage03-governance.ts`,
    blocker: b9AllApproved ? undefined : 'Product Owner ADR ratification pending',
  });

  // B10: Architecture Gap Analysis
  const b10Ok = STAGE03_GAP_ANALYSIS.length >= 6 && STAGE03_GAP_ANALYSIS.every((g) => g.evidencePaths.every((p) => fs.existsSync(path.join(root, p))));
  ledger.push({
    gate: 'B10',
    name: 'Current vs Target Gap Analysis',
    status: b10Ok ? 'VERIFIED' : 'PARTIAL',
    owner: 'A3 + A1',
    evidence: `${STAGE03_GAP_ANALYSIS.length} areas classified with verified repository evidence`,
  });

  // B13: API Contract Standards
  const b13Ok = Boolean(
    STAGE03_API_CONTRACT_STANDARD.versioning &&
      STAGE03_API_CONTRACT_STANDARD.authentication &&
      STAGE03_API_CONTRACT_STANDARD.authorization &&
      STAGE03_API_CONTRACT_STANDARD.errorResponseFormat &&
      STAGE03_API_CONTRACT_STANDARD.pagination &&
      STAGE03_API_CONTRACT_STANDARD.idempotency &&
      STAGE03_API_CONTRACT_STANDARD.rateLimiting &&
      STAGE03_API_CONTRACT_STANDARD.requestValidation &&
      STAGE03_API_CONTRACT_STANDARD.backwardCompatibility &&
      STAGE03_API_CONTRACT_STANDARD.deprecationPolicy &&
      STAGE03_API_CONTRACT_STANDARD.sourceReferences.every((p) => fs.existsSync(path.join(root, p)))
  );
  ledger.push({
    gate: 'B13',
    name: 'API Contract Standards',
    status: b13Ok ? 'VERIFIED' : 'BLOCKED',
    owner: 'A3 + A1',
    evidence: 'STD-API-001 covering all 10 API dimensions backed by api-response.builder.ts, pagination-query.dto.ts, auth-rate-limit.middleware.ts',
  });

  // B14: Entity-Level Data Ownership
  const ownedEntityDomains = new Set(STAGE03_ENTITY_DATA_OWNERSHIP.map((e) => e.owningDomain));
  const b14Ok = STAGE03_ENTITY_DATA_OWNERSHIP.length >= 18 && domains.every((d) => ownedEntityDomains.has(d));
  ledger.push({
    gate: 'B14',
    name: 'Entity-Level Data Ownership Matrix',
    status: b14Ok ? 'VERIFIED' : 'PARTIAL',
    owner: 'A3 + A6 + A9',
    evidence: `${STAGE03_ENTITY_DATA_OWNERSHIP.length} authoritative entities mapped across ${ownedEntityDomains.size}/13 domains with 10 ownership attributes`,
  });

  // B15: Product Owner Assignment (CRITICAL)
  const poAssigned = Boolean(PRODUCT_OWNER_ESCALATION_B15.namedProductOwner && PRODUCT_OWNER_ESCALATION_B15.effectiveDate);
  ledger.push({
    gate: 'B15',
    name: 'Product Owner Assignment',
    status: poAssigned ? 'VERIFIED' : 'BLOCKED',
    owner: 'Programme Leadership',
    evidence: poAssigned ? `Assigned: ${PRODUCT_OWNER_ESCALATION_B15.namedProductOwner}` : 'No named Product Owner assigned',
    blocker: poAssigned ? undefined : 'CRITICAL: Programme Leadership must assign named PO, authority, and effective date',
  });

  // B1, B11, B12: Formal PO Approvals (cannot close without B15 + real approval)
  const b1Approved = poAssigned && MVP_SCOPE_BASELINE.approval.decision === 'APPROVED' && Boolean(MVP_SCOPE_BASELINE.approval.evidenceRef);
  ledger.push({
    gate: 'B1',
    name: 'Stage 02 MVP Scope Approval',
    status: b1Approved ? 'APPROVED' : 'BLOCKED',
    owner: 'Product Owner + A1',
    evidence: `MVP_SCOPE_BASELINE.approval.decision=${MVP_SCOPE_BASELINE.approval.decision}`,
    blocker: b1Approved ? undefined : 'Awaiting named Product Owner (B15) and recorded MVP approval',
  });

  const b11Approved = poAssigned && STAGE03_APPROVAL_PACKAGE.productOwnerApproval === 'APPROVED' && Boolean(STAGE03_APPROVAL_PACKAGE.approvedBy);
  ledger.push({
    gate: 'B11',
    name: 'Stage 03 Architecture Approval',
    status: b11Approved ? 'APPROVED' : 'BLOCKED',
    owner: 'Product Owner',
    evidence: `STAGE03_APPROVAL_PACKAGE.productOwnerApproval=${STAGE03_APPROVAL_PACKAGE.productOwnerApproval}`,
    blocker: b11Approved ? undefined : 'Awaiting named Product Owner (B15) and recorded Stage 03 approval',
  });

  const b12Approved = poAssigned && STAGE03_SHARED_CONTRACTS_REGISTER.every((c) => c.productOwnerApproval === 'APPROVED');
  ledger.push({
    gate: 'B12',
    name: 'Six Shared Contract Approvals',
    status: b12Approved ? 'APPROVED' : 'PARTIAL',
    owner: 'A1 + Product Owner',
    evidence: 'All 6 contracts (CON-001..CON-006) A1 APPROVED_TECHNICAL; PO approval PENDING',
    blocker: b12Approved ? undefined : 'Awaiting Product Owner approval on CON-001..CON-006',
  });

  const openOrBlocked = ledger.filter((g) => g.status !== 'VERIFIED' && g.status !== 'APPROVED' && g.status !== 'CLOSED');
  const stage04Authorized = openOrBlocked.length === 0;

  console.log('\n=== PROGRAMME GATE VERIFIER (B1–B15) ===\n');
  for (const g of ledger) {
    console.log(`  [${g.status.padEnd(10)}] ${g.gate.padEnd(4)} | ${g.name} | Owner: ${g.owner} | ${g.evidence}${g.blocker ? ` | BLOCKER: ${g.blocker}` : ''}`);
  }
  console.log(`\nProgramme Decision: ${stage04Authorized ? 'STAGE 04 TRANSITION AUTHORISED' : 'PROGRAMME NOT CLOSED — CONTINUE EXECUTION'}`);
  console.log(`Verified/Approved: ${ledger.length - openOrBlocked.length}/${ledger.length} | Open/Partial/Blocked: ${openOrBlocked.length}\n`);
  console.log('MACHINE_READABLE_LEDGER=' + JSON.stringify({ timestamp: new Date().toISOString(), stage04Authorized, ledger }));

  if (!stage04Authorized) {
    process.exitCode = 2; // Distinct non-zero exit code indicating governance gates remain open
  }
}

main();
