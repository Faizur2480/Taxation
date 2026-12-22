import { CompanyEntityService } from '../services/CompanyEntityService';
import { DatabaseEngine } from '../../../database/src/engine/DatabaseEngine';

export function runCompanyEntityTests(): {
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

  const db = DatabaseEngine.getInstance();
  const service = new CompanyEntityService(db);
  const tenant1 = 'a0000000-0000-0000-0000-000000000001';
  const tenant2 = 'a0000000-0000-0000-0000-000000000002';
  const company1Id = 'c0000000-0000-0000-0000-000000000001';

  // 1. Company CRUD Persistence Test
  const newCompany = service.createCompany(tenant1, {
    companyCode: 'CMP-NEW-TECH',
    nameEn: 'GCC Tech Ventures Holding',
    nameAr: 'مشاريع الخليج التقنية القابضة',
    baseCurrency: 'USD',
  });
  assert('Company: Create persists in database with UUID and tenant scope', !!newCompany.id && newCompany.tenantId === tenant1);

  const retrieved = service.getCompany(tenant1, newCompany.id);
  assert('Company: Read retrieved accurately by tenant and ID', retrieved?.companyCode === 'CMP-NEW-TECH');

  // 2. Cross-Tenant Company Access Rejection
  const crossTenantGet = service.getCompany(tenant2, newCompany.id);
  assert('Company Security: Cannot retrieve another tenant\'s company', crossTenantGet === undefined);

  // 3. CR Number Validation Across GCC
  const validSaudiCr = service.validateCommercialRegistrationNumber('SA', '1010992817'); // 10 digits
  const invalidSaudiCr = service.validateCommercialRegistrationNumber('SA', '10109928'); // 8 digits (invalid)
  const validQatarCr = service.validateCommercialRegistrationNumber('QA', 'CR-QA-109284');

  assert('CR Validation: 10-digit Saudi CR validated', validSaudiCr);
  assert('CR Validation: Short Saudi CR rejected', !invalidSaudiCr);
  assert('CR Validation: Qatar CR format validated', validQatarCr);

  // 4. Tax Identification Number Validation
  const validZatcaTrn = service.validateTaxIdentificationNumber('SA', '300992817200003'); // 15 digits 3...3
  const invalidZatcaTrn = service.validateTaxIdentificationNumber('SA', '100992817200003'); // Not starting with 3
  const validFtaTrn = service.validateTaxIdentificationNumber('AE', '100294819200003'); // 15 digits 100...

  assert('TRN Validation: 15-digit ZATCA VAT TRN validated', validZatcaTrn);
  assert('TRN Validation: Non-ZATCA starting digit rejected', !invalidZatcaTrn);
  assert('TRN Validation: 15-digit UAE FTA TRN validated', validFtaTrn);

  // 5. Parent-Child Tenant Ownership Enforcement
  let crossTenantEntityError = false;
  try {
    service.createEntity(tenant2, company1Id, {
      countryCode: 'QA',
      entityCode: 'ENT-ILLEGAL-CROSS',
      legalNameEn: 'Illegal Cross Tenant Entity',
      legalForm: 'LLC',
      commercialRegistrationNumber: 'CR-QA-999999',
    });
  } catch (err: any) {
    crossTenantEntityError = err.message.includes('does not belong to tenant');
  }
  assert('Hierarchy Security: Cannot create entity under a company belonging to another tenant', crossTenantEntityError);

  // 6. Saudi Shareholding Split Validation
  const validShareholding = service.validateShareholding(60, 40);
  const invalidShareholding = service.validateShareholding(60, 50); // 110%
  assert('Shareholding: 60/40 partition equals 100%', validShareholding);
  assert('Shareholding: 60/50 partition rejected (must equal 100%)', !invalidShareholding);

  return { passed, failed, results };
}
