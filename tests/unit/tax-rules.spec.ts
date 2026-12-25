import { DeterministicTaxEngine } from '../../services/tax-engine/src/engine/DeterministicTaxEngine';
import { RuleRegistry } from '../../packages/rules-engine/src/registry/RuleRegistry';

export function runUnitTaxRulesTests() {
  const registry = RuleRegistry.getInstance();
  const _engine = new DeterministicTaxEngine();
  const results: { name: string; status: 'PASSED' | 'FAILED'; details?: string }[] = [];

  const activeUAERules = registry.queryApplicableRules({ jurisdiction: 'AE', taxPointDate: '2026-06-01' });
  if (activeUAERules.length > 0 && activeUAERules.every((r) => r.lifecycleStatus === 'PUBLISHED')) {
    results.push({ name: 'Unit: Effective-dating lookup returns active published rules only', status: 'PASSED' });
  } else {
    results.push({ name: 'Unit: Effective-dating lookup', status: 'FAILED' });
  }

  const saudiRules = registry.queryApplicableRules({ jurisdiction: 'SA', taxPointDate: '2026-01-01' });
  if (saudiRules.length > 0) {
    results.push({ name: 'Unit: Rule registry supports Saudi Arabia statutory provisions', status: 'PASSED' });
  } else {
    results.push({ name: 'Unit: Saudi rule query', status: 'FAILED' });
  }

  return {
    passed: results.filter((r) => r.status === 'PASSED').length,
    failed: results.filter((r) => r.status === 'FAILED').length,
    results,
  };
}
