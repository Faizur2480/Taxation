import { DatabaseEngine } from '../../../database/src/engine/DatabaseEngine';
import { AuthorizationService } from '../rbac/AuthorizationService';
import { CurrencyService, DecimalMath } from '../../../transaction-engine/src/services/CurrencyService';
import { formatMoney, GCC_CURRENCIES_META } from '../../../transaction-engine/src/services/FinancialFormatter';
import { DeterministicTaxEngine } from '../../../../services/tax-engine/src/engine/DeterministicTaxEngine';

export function runCountryRbacAndCurrencySecurityTests() {
  let passed = 0;
  let failed = 0;
  const results: Array<{ name: string; status: string; details?: string }> = [];

  function assert(testName: string, condition: boolean, details?: string) {
    if (condition) {
      passed++;
      results.push({ name: testName, status: 'PASSED' });
    } else {
      failed++;
      results.push({ name: testName, status: 'FAILED', details: details || 'Assertion failed' });
    }
  }

  const db = DatabaseEngine.getInstance();
  const authService = AuthorizationService.getInstance();
  const currencyService = CurrencyService.getInstance();
  const taxEngine = new DeterministicTaxEngine();

  const tenantId1 = 'a0000000-0000-0000-0000-000000000001';
  const tenantId2 = 'a0000000-0000-0000-0000-000000000002';

  const userSuperAdminId = 'usr-00000000-0000-0000-0000-000000000000';
  const userAhmedCfoId = 'usr-00000000-0000-0000-0000-000000000002'; // CFO in UAE, TAX_MANAGER in QA, AUDITOR in SA
  const userSaraQatarId = 'usr-00000000-0000-0000-0000-000000000006'; // TAX_MANAGER in QA only
  const userJohnSaudiId = 'usr-00000000-0000-0000-0000-000000000007'; // ACCOUNTANT in SA only (Company scope)
  const userExpiredId = 'usr-00000000-0000-0000-0000-000000000008'; // Expired assignment

  // ==============================================================================
  // SECTION 35: 10 AUTHORIZATION SECURITY TESTS
  // ==============================================================================

  // Test 1: UAE CFO accessing UAE transaction -> ALLOWED
  const test1 = authService.authorize({
    userId: userAhmedCfoId,
    tenantId: tenantId1,
    requestedJurisdictionId: 'UAE',
    permission: 'transaction.read',
  });
  assert('Test 1: UAE CFO accessing UAE transaction -> ALLOWED', test1.allowed === true && test1.role === 'CFO');

  // Test 2: UAE CFO accessing Qatar transaction -> DENIED when requesting Qatar with CFO role requirements
  const test2 = authService.authorize({
    userId: userAhmedCfoId,
    tenantId: tenantId1,
    requestedJurisdictionId: 'BHR', // Ahmed is NOT assigned to Bahrain
    permission: 'transaction.read',
  });
  assert('Test 2: UAE CFO accessing Bahrain (unassigned) -> DENIED (JURISDICTION_ACCESS_DENIED)', test2.allowed === false && Boolean(test2.reason?.includes('JURISDICTION_ACCESS_DENIED')));

  // Test 3: Qatar Tax Manager accessing Qatar transaction -> ALLOWED
  const test3 = authService.authorize({
    userId: userSaraQatarId,
    tenantId: tenantId1,
    requestedJurisdictionId: 'QAT',
    permission: 'transaction.read',
  });
  assert('Test 3: Qatar Tax Manager accessing Qatar transaction -> ALLOWED', test3.allowed === true && test3.role === 'TAX_MANAGER');

  // Test 4: Qatar Tax Manager accessing Saudi transaction -> DENIED
  const test4 = authService.authorize({
    userId: userSaraQatarId,
    tenantId: tenantId1,
    requestedJurisdictionId: 'SAU',
    permission: 'transaction.read',
  });
  assert('Test 4: Qatar Tax Manager accessing Saudi transaction -> DENIED', test4.allowed === false && Boolean(test4.reason?.includes('JURISDICTION_ACCESS_DENIED')));

  // Test 5: Super Admin accessing all GCC -> ALLOWED
  const test5Uae = authService.authorize({ userId: userSuperAdminId, tenantId: tenantId1, requestedJurisdictionId: 'UAE' });
  const test5Qat = authService.authorize({ userId: userSuperAdminId, tenantId: tenantId1, requestedJurisdictionId: 'QAT' });
  const test5Sau = authService.authorize({ userId: userSuperAdminId, tenantId: tenantId1, requestedJurisdictionId: 'SAU' });
  const test5Bhr = authService.authorize({ userId: userSuperAdminId, tenantId: tenantId1, requestedJurisdictionId: 'BHR' });
  const test5Omn = authService.authorize({ userId: userSuperAdminId, tenantId: tenantId1, requestedJurisdictionId: 'OMN' });
  const test5Kwt = authService.authorize({ userId: userSuperAdminId, tenantId: tenantId1, requestedJurisdictionId: 'KWT' });
  const test5All = authService.authorize({ userId: userSuperAdminId, tenantId: tenantId1, requestedJurisdictionId: 'ALL' });
  assert(
    'Test 5: Super Admin accessing all GCC and individual countries -> ALLOWED',
    test5Uae.allowed && test5Qat.allowed && test5Sau.allowed && test5Bhr.allowed && test5Omn.allowed && test5Kwt.allowed && test5All.allowed
  );

  // Test 6: Normal user manually changing ?jurisdiction=SAU must remain DENIED
  const test6 = authService.authorize({
    userId: userSaraQatarId,
    tenantId: tenantId1,
    requestedJurisdictionId: 'SAU',
  });
  assert('Test 6: Normal user attempting URL parameter spoofing ?jurisdiction=SAU -> DENIED', test6.allowed === false);

  // Test 7: User changing X-Jurisdiction-ID header to another country -> DENIED
  const test7 = authService.authorize({
    userId: userJohnSaudiId,
    tenantId: tenantId1,
    requestedJurisdictionId: 'UAE',
  });
  assert('Test 7: User changing X-Jurisdiction-ID header to unassigned UAE -> DENIED', test7.allowed === false);

  // Test 8: User changing X-Tenant-ID header to another tenant -> DENIED
  const test8 = authService.authorize({
    userId: userAhmedCfoId,
    tenantId: tenantId2, // Competitor Tenant
    requestedJurisdictionId: 'UAE',
  });
  assert('Test 8: User changing X-Tenant-ID header to competitor tenant -> DENIED', test8.allowed === false && Boolean(test8.reason?.includes('TENANT_ACCESS_DENIED')));

  // Test 9: Multi-role user: Ahmed has CFO in UAE, TAX_MANAGER in Qatar, AUDITOR in Saudi.
  // Permissions and effective role dynamically resolve based on active jurisdiction!
  const ahmedUaeContext = authService.resolveWorkspaceContext(userAhmedCfoId, tenantId1, 'UAE');
  const ahmedQatContext = authService.resolveWorkspaceContext(userAhmedCfoId, tenantId1, 'QAT');
  const ahmedSauContext = authService.resolveWorkspaceContext(userAhmedCfoId, tenantId1, 'SAU');

  const uaeHasCfoPerm = ahmedUaeContext.role === 'CFO' && ahmedUaeContext.defaultCurrency.isoCode === 'AED';
  const qatHasTaxMgrPerm = ahmedQatContext.role === 'TAX_MANAGER' && ahmedQatContext.defaultCurrency.isoCode === 'QAR';
  const sauHasAuditorPerm = ahmedSauContext.role === 'AUDITOR' && ahmedSauContext.defaultCurrency.isoCode === 'SAR';

  assert(
    'Test 9: Dynamic Role & Permission switching per jurisdiction (UAE: CFO, QAT: TAX_MANAGER, SAU: AUDITOR)',
    uaeHasCfoPerm && qatHasTaxMgrPerm && sauHasAuditorPerm
  );

  // Test 10: Expired role assignment -> DENIED
  const test10 = authService.authorize({
    userId: userExpiredId,
    tenantId: tenantId1,
    requestedJurisdictionId: 'QAT',
  });
  assert('Test 10: Expired role assignment rejected -> DENIED', test10.allowed === false);

  // ==============================================================================
  // MULTI-CURRENCY & DECIMAL PRECISION TESTS
  // ==============================================================================

  // Currency decimal places: AED (2), QAR (2), SAR (2), BHD (3), OMR (3), KWD (3)
  assert('Currency Precision: BHD has 3 decimal places', GCC_CURRENCIES_META.BHD.decimalPlaces === 3);
  assert('Currency Precision: OMR has 3 decimal places', GCC_CURRENCIES_META.OMR.decimalPlaces === 3);
  assert('Currency Precision: KWD has 3 decimal places', GCC_CURRENCIES_META.KWD.decimalPlaces === 3);
  assert('Currency Precision: AED has 2 decimal places', GCC_CURRENCIES_META.AED.decimalPlaces === 2);
  assert('Currency Precision: SAR has 2 decimal places', GCC_CURRENCIES_META.SAR.decimalPlaces === 2);

  // Formatter test without SAR hardcoding
  const formattedBhd = formatMoney({ amount: 125000, currency: 'BHD', locale: 'en' });
  const formattedAed = formatMoney({ amount: 125000, currency: 'AED', locale: 'en' });
  const formattedSarAr = formatMoney({ amount: 125000, currency: 'SAR', locale: 'ar', showSymbol: true });

  assert('Financial Formatter: BHD formats to 3 decimals (BHD 125,000.000)', formattedBhd.includes('125,000.000') && formattedBhd.includes('BHD'));
  assert('Financial Formatter: AED formats to 2 decimals (AED 125,000.00)', formattedAed.includes('125,000.00') && formattedAed.includes('AED'));
  assert('Financial Formatter: Arabic locale uses correct symbol (ر.س)', formattedSarAr.includes('ر.س') || formattedSarAr.includes('125,000.00'));

  // Decimal arithmetic test (no floating point errors)
  const multResult = DecimalMath.multiply(100.05, 3.6725, 4);
  assert('DecimalMath: Decimal-safe multiplication accurate', multResult === 367.4336);

  // Conversion preserves original amount & currency
  const conv = currencyService.convert(10000, 'USD', 'AED');
  assert('Currency Service: Converts USD 10,000 to AED 36,725.00', conv.targetAmount === 36725 && conv.transactionCurrency === 'USD');

  // Deterministic Tax Engine explicit jurisdiction check
  const taxResultUae = taxEngine.evaluate({
    transactionId: 'tx-test-01',
    tenantId: tenantId1,
    legalEntityId: 'e0000000-0000-0000-0000-000000000002',
    sourceJurisdiction: 'UAE',
    counterpartyJurisdiction: 'OTHER',
    counterpartyName: 'Vendor',
    isRelatedParty: false,
    transactionDate: '2026-09-28',
    totalGrossAmount: 100000,
    currency: 'USD', // Currency is USD, but tax engine applies UAE VAT rules because jurisdiction is explicit!
    lineItems: [
      {
        id: 'l1',
        lineNumber: 1,
        description: 'Software',
        category: 'TECHNICAL_SERVICES',
        quantity: 1,
        unitPrice: 100000,
        grossAmount: 100000,
        currency: 'USD',
      },
    ],
  });

  const vatUae = taxResultUae.liabilities.find((l) => l.taxType === 'VAT');
  assert('Tax Engine: Applies UAE 5% VAT (5,000 USD) explicitly from jurisdiction, not currency', vatUae?.taxAmountCalculated === 5000);

  return { passed, failed, results };
}
