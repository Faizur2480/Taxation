import { runDesignSystemGovernanceTests } from '../tests/unit/design-system-governance.spec';

console.log('================================================================');
console.log('🎨 GCC FINANCE OS — DESIGN SYSTEM & PALETTE GOVERNANCE CHECKS');
console.log('================================================================\n');

const outcome = runDesignSystemGovernanceTests();

for (const r of outcome.results) {
  if (r.status === 'PASSED') {
    console.log(`  ✅ ${r.name}`);
  } else {
    console.error(`  ❌ ${r.name}`);
    if (r.details) {
      console.error(`     ${r.details}`);
    }
  }
}

console.log('\n================================================================');
console.log(`🏁 DESIGN SYSTEM CHECKS: ${outcome.passed} PASSED, ${outcome.failed} FAILED`);
console.log('================================================================');

process.exit(outcome.failed > 0 ? 1 : 0);
