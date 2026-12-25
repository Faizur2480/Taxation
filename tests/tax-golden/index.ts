import { runUAETaxGoldenTests } from './uae/uae-tax.golden.spec';
import { runQatarTaxGoldenTests } from './qatar/qatar-tax.golden.spec';
import { runSaudiTaxGoldenTests } from './saudi/saudi-tax.golden.spec';
import { runBahrainTaxGoldenTests } from './bahrain/bahrain-tax.golden.spec';
import { runOmanTaxGoldenTests } from './oman/oman-tax.golden.spec';
import { runKuwaitTaxGoldenTests } from './kuwait/kuwait-tax.golden.spec';

export function runAllTaxGoldenTests() {
  const uae = runUAETaxGoldenTests();
  const qatar = runQatarTaxGoldenTests();
  const saudi = runSaudiTaxGoldenTests();
  const bahrain = runBahrainTaxGoldenTests();
  const oman = runOmanTaxGoldenTests();
  const kuwait = runKuwaitTaxGoldenTests();

  const allResults = [
    ...uae.results,
    ...qatar.results,
    ...saudi.results,
    ...bahrain.results,
    ...oman.results,
    ...kuwait.results,
  ];

  return {
    passed: allResults.filter((r) => r.status === 'PASSED').length,
    failed: allResults.filter((r) => r.status === 'FAILED').length,
    results: allResults,
  };
}
