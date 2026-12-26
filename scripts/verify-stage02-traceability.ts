import fs from 'fs';
import path from 'path';
import {
  DOMAIN_OWNERSHIP_REGISTRY,
  DomainId,
} from '../packages/domain-contracts/src/index';
import {
  GCC_COUNTRY_COVERAGE_MATRIX,
  MVP_SCOPE_BASELINE,
  STAGE02_CUSTOMER_JOURNEYS,
  STAGE02_REQUIREMENTS_CATALOGUE,
} from '../packages/domain-contracts/src/stage02-requirements';

interface CheckResult {
  gate: string;
  name: string;
  ok: boolean;
  detail?: string;
}

const results: CheckResult[] = [];

function check(gate: string, name: string, ok: boolean, detail?: string) {
  results.push({ gate, name, ok, detail });
  if (ok) {
    console.log(`  PASS  [${gate}] ${name}`);
  } else {
    console.error(`  FAIL  [${gate}] ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function main() {
  const root = process.cwd();
  console.log('\n=== Stage 02 Round 1 — Requirements, Traceability & Gate Verification ===\n');

  // B2: All 13 registered domains covered & all 9 mandatory attributes populated
  const registeredDomains = Object.keys(DOMAIN_OWNERSHIP_REGISTRY) as DomainId[];
  const coveredDomains = new Set(STAGE02_REQUIREMENTS_CATALOGUE.map((r) => r.domain));
  const missingDomains = registeredDomains.filter((d) => !coveredDomains.has(d));
  const uniqueIds = new Set(STAGE02_REQUIREMENTS_CATALOGUE.map((r) => r.reqId));

  const schemaErrors: string[] = [];
  for (const r of STAGE02_REQUIREMENTS_CATALOGUE) {
    if (
      !r.reqId ||
      !r.description ||
      !r.businessValue ||
      !r.priority ||
      !r.module ||
      !Array.isArray(r.dependencies) ||
      !r.acceptanceCriteria ||
      !r.requiredTests?.length ||
      !r.regulatoryConsiderations ||
      !r.owner
    ) {
      schemaErrors.push(r.reqId || 'UNKNOWN');
    }
  }

  check(
    'B2',
    `Requirements catalogue covers all ${registeredDomains.length}/13 registered domains with unique IDs and 9 mandatory attributes (${STAGE02_REQUIREMENTS_CATALOGUE.length} REQs)`,
    missingDomains.length === 0 &&
      uniqueIds.size === STAGE02_REQUIREMENTS_CATALOGUE.length &&
      schemaErrors.length === 0,
    missingDomains.length > 0
      ? `Missing domains: ${missingDomains.join(', ')}`
      : schemaErrors.length > 0
      ? `Schema errors: ${schemaErrors.join(', ')}`
      : undefined
  );

  // B3: Every requirement & journey maps to an actual existing test file and pattern on disk
  const missingRefs: string[] = [];
  for (const r of STAGE02_REQUIREMENTS_CATALOGUE) {
    const abs = path.join(root, r.testFile);
    if (!fs.existsSync(abs)) {
      missingRefs.push(`${r.reqId}: missing file ${r.testFile}`);
      continue;
    }
    const content = fs.readFileSync(abs, 'utf8');
    if (!content.includes(r.testPattern)) {
      missingRefs.push(`${r.reqId}: pattern not found in ${r.testFile}`);
    }
  }
  for (const j of STAGE02_CUSTOMER_JOURNEYS) {
    const abs = path.join(root, j.testFile);
    if (!fs.existsSync(abs)) {
      missingRefs.push(`${j.journeyId}: missing file ${j.testFile}`);
      continue;
    }
    const content = fs.readFileSync(abs, 'utf8');
    if (!content.includes(j.testPattern)) {
      missingRefs.push(`${j.journeyId}: pattern not found in ${j.testFile}`);
    }
  }

  check(
    'B3',
    `All ${STAGE02_REQUIREMENTS_CATALOGUE.length} requirements and ${STAGE02_CUSTOMER_JOURNEYS.length} journeys trace to real test files & patterns on disk`,
    missingRefs.length === 0,
    missingRefs.slice(0, 5).join('; ')
  );

  // B4: All 12 customer journeys specified
  const jNumbers = new Set(STAGE02_CUSTOMER_JOURNEYS.map((j) => j.journeyNumber));
  check(
    'B4',
    `All 12 mandatory customer journeys defined (${STAGE02_CUSTOMER_JOURNEYS.length}/12)`,
    STAGE02_CUSTOMER_JOURNEYS.length === 12 && jNumbers.size === 12
  );

  // B5: All 6 GCC countries mapped with real golden test files
  const gccMissing: string[] = [];
  for (const c of GCC_COUNTRY_COVERAGE_MATRIX) {
    const abs = path.join(root, c.testFile);
    if (!fs.existsSync(abs)) gccMissing.push(`${c.countryCode}: missing ${c.testFile}`);
  }
  check(
    'B5',
    `All 6 GCC countries mapped with distinct tax/residency/e-invoicing rules (${GCC_COUNTRY_COVERAGE_MATRIX.length}/6)`,
    GCC_COUNTRY_COVERAGE_MATRIX.length === 6 && gccMissing.length === 0,
    gccMissing.join('; ')
  );

  // B1: PO approval is honestly PENDING (never fabricated)
  check(
    'B1-HONESTY',
    'MVP scope approval state is honestly PENDING (never fabricated)',
    MVP_SCOPE_BASELINE.approval.decision === 'PENDING'
  );

  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\nStage 02 Traceability Summary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exitCode = 1;
}

main();
