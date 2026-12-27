import {
  resolveTenantConfig,
  setTenantOverride,
  getTenantOverride,
  getCountryPack,
  isCountryCertified,
  COUNTRY_PACKS,
  jurisdictionCode3ToCode2,
  jurisdictionCode2ToCode3,
} from '../../packages/config/src';

export function runTenantConfigTests(): {
  passed: number;
  failed: number;
  results: Array<{ name: string; status: 'PASSED' | 'FAILED'; details?: string }>;
} {
  const results: Array<{ name: string; status: 'PASSED' | 'FAILED'; details?: string }> = [];
  let passed = 0;
  let failed = 0;

  function assert(name: string, condition: boolean, details?: string) {
    if (condition) {
      passed++;
      results.push({ name, status: 'PASSED', details });
    } else {
      failed++;
      results.push({ name, status: 'FAILED', details: details || 'Assertion failed' });
    }
  }

  // 1. Country pack lookup for all 6 GCC jurisdictions
  const codes: Array<{ code2: string; code3: string }> = [
    { code2: 'AE', code3: 'UAE' },
    { code2: 'SA', code3: 'SAU' },
    { code2: 'QA', code3: 'QAT' },
    { code2: 'BH', code3: 'BHR' },
    { code2: 'OM', code3: 'OMN' },
    { code2: 'KW', code3: 'KWT' },
  ];

  codes.forEach(({ code2, code3 }) => {
    const pack = getCountryPack(code2 as any);
    assert(
      `Country Pack: ${code2} resolves to ${pack.taxAuthorityName}`,
      pack.countryCode === code2 && pack.taxAuthorityName.length > 0
    );
  });

  // 2. Jurisdiction code3 -> code2 conversion
  assert('Code3->Code2: UAE -> AE', jurisdictionCode3ToCode2('UAE') === 'AE');
  assert('Code3->Code2: QAT -> QA', jurisdictionCode3ToCode2('QAT') === 'QA');
  assert('Code3->Code2: SAU -> SA', jurisdictionCode3ToCode2('SAU') === 'SA');
  assert('Code3->Code2: BHR -> BH', jurisdictionCode3ToCode2('BHR') === 'BH');
  assert('Code3->Code2: OMN -> OM', jurisdictionCode3ToCode2('OMN') === 'OM');
  assert('Code3->Code2: KWT -> KW', jurisdictionCode3ToCode2('KWT') === 'KW');

  // 3. Jurisdiction code2 -> code3 conversion
  assert('Code2->Code3: AE -> UAE', jurisdictionCode2ToCode3('AE') === 'UAE');
  assert('Code2->Code3: QA -> QAT', jurisdictionCode2ToCode3('QA') === 'QAT');

  // 4. Certification status (launch scope: AE + SA certified)
  assert('Certification: AE is certified', isCountryCertified('AE') === true);
  assert('Certification: SA is certified', isCountryCertified('SA') === true);
  assert('Certification: QA is not certified', isCountryCertified('QA') === false);
  assert('Certification: BH is not certified', isCountryCertified('BH') === false);
  assert('Certification: OM is not certified', isCountryCertified('OM') === false);
  assert('Certification: KW is not certified', isCountryCertified('KW') === false);

  // 5. Tenant config resolution — tenant > country > global precedence
  const tenantId = 't-config-test-001';
  setTenantOverride({
    tenantId,
    primaryCountry: 'AE',
    locale: 'ar',
    aiProvider: 'local-stub',
    adminTier: 'FIRM',
    allowedJurisdictions: ['AE'],
    updatedAt: new Date().toISOString(),
  });

  const resolved = resolveTenantConfig(tenantId, 'AE');
  assert('Resolve: tenant locale (ar) wins over global (en)', resolved.locale === 'ar');
  assert('Resolve: tenant adminTier (FIRM) resolved', resolved.adminTier === 'FIRM');
  assert('Resolve: country pack is AE pack', resolved.countryPack.countryCode === 'AE');
  assert('Resolve: tenant aiProvider (local-stub) wins', resolved.aiProvider === 'local-stub');
  assert('Resolve: isCountryCertified true for AE', resolved.isCountryCertified === true);

  // 6. Tenant override isolation — one tenant's config does not leak to another
  const tenant2 = 't-config-test-002';
  const resolvedTenant2 = resolveTenantConfig(tenant2, 'SA');
  assert('Isolation: Tenant 2 uses default locale (en) not tenant 1 locale (ar)', resolvedTenant2.locale === 'en');

  // 7. Feature flag resolution — country pack > global core
  // SA country pack has zakatCalculation: true; global default is false
  assert('Flag: SA country pack enables zakatCalculation', resolvedTenant2.enabledFeatures.zakatCalculation === true);

  // AE country pack has hijriCalendar: false; global default also false
  assert('Flag: AE country pack hijriCalendar false', resolved.enabledFeatures.hijriCalendar === false);

  // 8. UNSUPPORTED country pack skeleton has empty regimes; QA overrides them but remains uncertified
  const unsupportedPack = COUNTRY_PACKS.QA;
  assert('Unsupported Pack: QA is not certified for launch', isCountryCertified('QA') === false);
  assert('Unsupported Pack: QA has e-invoicing enabled despite pending certification', unsupportedPack.eInvoicingEnabled === true);

  return {
    passed,
    failed,
    results,
  };
}
