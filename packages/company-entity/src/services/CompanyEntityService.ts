import {
  Company,
  LegalEntity,
  Branch,
  TaxRegistration,
  Shareholder,
  Director,
  EntityStatus,
} from '../types';
import { GCCJurisdiction, CryptoUtils } from '../../../types/src';
import { DatabaseEngine, DbCompany, DbLegalEntity, DbBranch, DbTaxRegistration } from '../../../database/src/engine/DatabaseEngine';

export class CompanyEntityService {
  private readonly db: DatabaseEngine;

  constructor(db?: DatabaseEngine) {
    this.db = db || DatabaseEngine.getInstance();
  }

  // ==========================================
  // VALIDATION HELPERS
  // ==========================================
  public validateCommercialRegistrationNumber(country: GCCJurisdiction, cr: string): boolean {
    if (!cr || typeof cr !== 'string') return false;
    const clean = cr.trim();
    if (country === 'SA') {
      return /^\d{10}$/.test(clean);
    }
    if (country === 'AE') {
      return clean.length >= 5 && /^[A-Za-z0-9-]+$/.test(clean);
    }
    if (country === 'QA') {
      return clean.length >= 5 && /^[A-Za-z0-9-]+$/.test(clean);
    }
    return clean.length >= 4 && /^[A-Za-z0-9-]+$/.test(clean);
  }

  public validateTaxIdentificationNumber(country: GCCJurisdiction, tin: string): boolean {
    if (!tin || typeof tin !== 'string') return false;
    const clean = tin.trim();
    if (country === 'SA') {
      return /^3\d{13}3$/.test(clean);
    }
    if (country === 'AE') {
      return /^100\d{12}$/.test(clean);
    }
    if (country === 'QA') {
      return clean.length >= 6 && /^[A-Za-z0-9-]+$/.test(clean);
    }
    return clean.length >= 6 && /^[A-Za-z0-9-]+$/.test(clean);
  }

  public validateShareholding(saudiPct: number, foreignPct: number): boolean {
    const sum = Number(saudiPct) + Number(foreignPct);
    return Math.abs(sum - 100) < 0.01;
  }

  // ==========================================
  // COMPANY OPERATIONS
  // ==========================================
  public listCompanies(tenantId: string): Company[] {
    const raw = Array.from(this.db.companies.values());
    const tenantCompanies = this.db.rlsGuard(raw, tenantId);
    return tenantCompanies.map((c) => this.mapDbCompanyToModel(c));
  }

  public getCompany(tenantId: string, companyId: string): Company | undefined {
    const raw = this.db.companies.get(companyId);
    if (!raw || raw.tenantId !== tenantId) return undefined;
    return this.mapDbCompanyToModel(raw);
  }

  public createCompany(
    tenantId: string,
    data: {
      companyCode: string;
      nameEn: string;
      nameAr?: string;
      fiscalYearEndMonth?: number;
      baseCurrency?: string;
    },
    actorId?: string
  ): Company {
    if (!data.companyCode || !data.nameEn) {
      throw new Error('Validation error: companyCode and nameEn are mandatory');
    }

    const existing = Array.from(this.db.companies.values()).find(
      (c) => c.tenantId === tenantId && c.companyCode.toUpperCase() === data.companyCode.toUpperCase()
    );
    if (existing) {
      throw new Error(`Conflict: Company with code '${data.companyCode}' already exists in tenant`);
    }

    const id = `c-${CryptoUtils.randomUUID()}`;
    const now = new Date().toISOString();

    const dbCompany: DbCompany = {
      id,
      tenantId,
      companyCode: data.companyCode.toUpperCase(),
      nameEn: data.nameEn,
      nameAr: data.nameAr,
      status: 'ACTIVE',
      fiscalYearEndMonth: data.fiscalYearEndMonth || 12,
      baseCurrency: data.baseCurrency || 'USD',
      functionalCurrency: data.baseCurrency || 'USD',
      reportingCurrency: data.baseCurrency || 'USD',
      createdAt: now,
      updatedAt: now,
    };

    this.db.companies.set(id, dbCompany);

    this.db.logAudit({
      tenantId,
      recordType: 'COMPANY',
      recordId: id,
      action: 'CREATE',
      userId: actorId,
      changes: { company: { before: null, after: dbCompany } },
    });

    return this.mapDbCompanyToModel(dbCompany);
  }

  public updateCompany(
    tenantId: string,
    companyId: string,
    data: Partial<Pick<Company, 'nameEn' | 'nameAr' | 'fiscalYearEndMonth' | 'baseCurrency' | 'status'>>,
    actorId?: string
  ): Company {
    const existing = this.db.companies.get(companyId);
    if (!existing || existing.tenantId !== tenantId) {
      throw new Error(`Company not found or access denied: ${companyId}`);
    }

    const updated: DbCompany = {
      ...existing,
      ...data,
      updatedAt: new Date().toISOString(),
    };

    this.db.companies.set(companyId, updated);

    this.db.logAudit({
      tenantId,
      recordType: 'COMPANY',
      recordId: companyId,
      action: 'UPDATE',
      userId: actorId,
      changes: { company: { before: existing, after: updated } },
    });

    return this.mapDbCompanyToModel(updated);
  }

  public archiveCompany(tenantId: string, companyId: string, actorId?: string): boolean {
    const existing = this.db.companies.get(companyId);
    if (!existing || existing.tenantId !== tenantId) {
      throw new Error(`Company not found or access denied: ${companyId}`);
    }

    existing.status = 'ARCHIVED';
    existing.updatedAt = new Date().toISOString();

    this.db.logAudit({
      tenantId,
      recordType: 'COMPANY',
      recordId: companyId,
      action: 'DELETE',
      userId: actorId,
      changes: { status: { before: 'ACTIVE', after: 'ARCHIVED' } },
    });

    return true;
  }

  // ==========================================
  // LEGAL ENTITY OPERATIONS
  // ==========================================
  public listEntities(tenantId: string, companyId?: string, countryCode?: GCCJurisdiction): LegalEntity[] {
    const raw = Array.from(this.db.legalEntities.values());
    let entities = this.db.rlsGuard(raw, tenantId).filter((e) => e.status !== 'ARCHIVED');
    if (companyId) entities = entities.filter((e) => e.companyId === companyId);
    if (countryCode) entities = entities.filter((e) => e.countryCode === countryCode);

    return entities.map((e) => this.mapDbEntityToModel(e));
  }

  public getEntity(tenantId: string, entityId: string): LegalEntity | undefined {
    const raw = this.db.legalEntities.get(entityId);
    if (!raw || raw.tenantId !== tenantId) return undefined;
    return this.mapDbEntityToModel(raw);
  }

  public createEntity(
    tenantId: string,
    companyId: string,
    data: {
      countryCode: GCCJurisdiction;
      entityCode: string;
      legalNameEn: string;
      legalNameAr?: string;
      legalForm: string;
      commercialRegistrationNumber: string;
      crExpiryDate?: string;
      isFreeZoneEntity?: boolean;
      freeZoneName?: string;
      isQualifyingFreeZonePerson?: boolean;
      saudiShareholdingPct?: number;
      foreignShareholdingPct?: number;
      taxRegistrations?: Array<{ taxType: string; registrationNumber: string; filingFrequency: string }>;
    },
    actorId?: string
  ): LegalEntity {
    const company = this.db.companies.get(companyId);
    if (!company || company.tenantId !== tenantId) {
      throw new Error(`Parent company '${companyId}' does not belong to tenant '${tenantId}'`);
    }

    if (!this.validateCommercialRegistrationNumber(data.countryCode, data.commercialRegistrationNumber)) {
      throw new Error(`Invalid Commercial Registration Number '${data.commercialRegistrationNumber}' for jurisdiction ${data.countryCode}`);
    }

    const duplicateCr = Array.from(this.db.legalEntities.values()).find(
      (e) =>
        e.tenantId === tenantId &&
        e.countryCode === data.countryCode &&
        e.commercialRegistrationNumber === data.commercialRegistrationNumber &&
        e.status !== 'ARCHIVED'
    );
    if (duplicateCr) {
      throw new Error(`CR Number '${data.commercialRegistrationNumber}' already exists for jurisdiction ${data.countryCode}`);
    }

    const saudiPct = data.saudiShareholdingPct ?? (data.countryCode === 'SA' ? 50 : 0);
    const foreignPct = data.foreignShareholdingPct ?? (data.countryCode === 'SA' ? 50 : 100);
    if (data.countryCode === 'SA' && !this.validateShareholding(saudiPct, foreignPct)) {
      throw new Error(`Saudi shareholding (${saudiPct}%) + Foreign shareholding (${foreignPct}%) must equal 100%`);
    }

    const id = `ent-${CryptoUtils.randomUUID()}`;
    const now = new Date().toISOString();

    const dbEntity: DbLegalEntity = {
      id,
      tenantId,
      companyId,
      countryCode: data.countryCode,
      entityCode: data.entityCode.toUpperCase(),
      legalNameEn: data.legalNameEn,
      legalNameAr: data.legalNameAr,
      legalForm: data.legalForm,
      functionalCurrency: data.countryCode === 'QA' ? 'QAR' : data.countryCode === 'AE' ? 'AED' : data.countryCode === 'SA' ? 'SAR' : data.countryCode === 'BH' ? 'BHD' : data.countryCode === 'OM' ? 'OMR' : 'KWD',
      commercialRegistrationNumber: data.commercialRegistrationNumber,
      crExpiryDate: data.crExpiryDate,
      isFreeZoneEntity: !!data.isFreeZoneEntity,
      freeZoneName: data.freeZoneName,
      isQualifyingFreeZonePerson: !!data.isQualifyingFreeZonePerson,
      saudiShareholdingPct: saudiPct,
      foreignShareholdingPct: foreignPct,
      status: 'ACTIVE',
      createdAt: now,
      updatedAt: now,
    };

    this.db.legalEntities.set(id, dbEntity);

    if (data.taxRegistrations && data.taxRegistrations.length > 0) {
      for (const reg of data.taxRegistrations) {
        const regId = `tax-reg-${CryptoUtils.randomUUID()}`;
        this.db.taxRegistrations.set(regId, {
          id: regId,
          tenantId,
          legalEntityId: id,
          taxType: reg.taxType as any,
          registrationNumber: reg.registrationNumber,
          effectiveFrom: now.split('T')[0],
          status: 'ACTIVE',
          filingFrequency: (reg.filingFrequency as any) || 'MONTHLY',
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    this.db.logAudit({
      tenantId,
      recordType: 'LEGAL_ENTITY',
      recordId: id,
      action: 'CREATE',
      userId: actorId,
      changes: { entity: { before: null, after: dbEntity } },
    });

    return this.mapDbEntityToModel(dbEntity);
  }

  public updateEntity(
    tenantId: string,
    entityId: string,
    data: Partial<Omit<LegalEntity, 'id' | 'tenantId' | 'companyId' | 'createdAt'>>,
    actorId?: string
  ): LegalEntity {
    const existing = this.db.legalEntities.get(entityId);
    if (!existing || existing.tenantId !== tenantId) {
      throw new Error(`Legal entity not found or access denied: ${entityId}`);
    }

    const updated: DbLegalEntity = {
      ...existing,
      ...data,
      status: (data.status as any) || existing.status,
      isQualifyingFreeZonePerson: data.isQualifyingFreeZonePerson !== undefined ? !!data.isQualifyingFreeZonePerson : existing.isQualifyingFreeZonePerson,
      updatedAt: new Date().toISOString(),
    };

    this.db.legalEntities.set(entityId, updated);

    this.db.logAudit({
      tenantId,
      recordType: 'LEGAL_ENTITY',
      recordId: entityId,
      action: 'UPDATE',
      userId: actorId,
      changes: { entity: { before: existing, after: updated } },
    });

    return this.mapDbEntityToModel(updated);
  }

  public archiveEntity(tenantId: string, entityId: string, actorId?: string): boolean {
    const existing = this.db.legalEntities.get(entityId);
    if (!existing || existing.tenantId !== tenantId) {
      throw new Error(`Legal entity not found or access denied: ${entityId}`);
    }

    existing.status = 'ARCHIVED';
    existing.updatedAt = new Date().toISOString();

    this.db.logAudit({
      tenantId,
      recordType: 'LEGAL_ENTITY',
      recordId: entityId,
      action: 'DELETE',
      userId: actorId,
      changes: { status: { before: 'ACTIVE', after: 'ARCHIVED' } },
    });

    return true;
  }

  // ==========================================
  // MAPPER HELPERS
  // ==========================================
  private mapDbCompanyToModel(c: DbCompany): Company {
    const entityCount = Array.from(this.db.legalEntities.values()).filter(
      (e) => e.tenantId === c.tenantId && e.companyId === c.id && e.status !== 'ARCHIVED'
    ).length;

    return {
      id: c.id,
      tenantId: c.tenantId,
      companyCode: c.companyCode,
      nameEn: c.nameEn,
      nameAr: c.nameAr || '',
      status: c.status,
      fiscalYearEndMonth: c.fiscalYearEndMonth,
      baseCurrency: c.baseCurrency,
      legalEntitiesCount: entityCount,
      totalActiveBranches: 0,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    };
  }

  private mapDbEntityToModel(e: DbLegalEntity): LegalEntity {
    const registrations = Array.from(this.db.taxRegistrations.values())
      .filter((r) => r.tenantId === e.tenantId && r.legalEntityId === e.id)
      .map((r) => ({
        id: r.id,
        taxType: r.taxType,
        registrationNumber: r.registrationNumber,
        effectiveFrom: r.effectiveFrom,
        status: r.status,
        filingFrequency: r.filingFrequency,
      }));

    const branches = Array.from(this.db.branches.values())
      .filter((b) => b.tenantId === e.tenantId && b.legalEntityId === e.id && b.status !== 'ARCHIVED')
      .map((b) => ({
        id: b.id,
        branchCode: b.branchCode,
        nameEn: b.nameEn,
        nameAr: b.nameAr,
        city: b.city,
        addressEn: b.addressEn,
        isMainBranch: b.isMainBranch,
        status: b.status,
      }));

    return {
      id: e.id,
      tenantId: e.tenantId,
      companyId: e.companyId,
      countryCode: e.countryCode,
      entityCode: e.entityCode,
      legalNameEn: e.legalNameEn,
      legalNameAr: e.legalNameAr || '',
      legalForm: e.legalForm as any,
      commercialRegistrationNumber: e.commercialRegistrationNumber,
      crExpiryDate: e.crExpiryDate || '2028-12-31',
      status: (e.status as EntityStatus) || 'ACTIVE',
      isFreeZoneEntity: e.isFreeZoneEntity,
      freeZoneName: e.freeZoneName,
      isQualifyingFreeZonePerson: e.isQualifyingFreeZonePerson,
      saudiShareholdingPct: Number(e.saudiShareholdingPct),
      foreignShareholdingPct: Number(e.foreignShareholdingPct),
      taxRegistrations: registrations as any,
      branches: branches as any,
      shareholders: [],
      directors: [],
      activities: [],
      createdAt: e.createdAt,
      updatedAt: e.updatedAt,
    };
  }
}
