import { GccTaxPassport, GroupTaxMapNode } from '../types';
import { GCCJurisdiction } from '../../../types/src';

export class TaxPassportService {
  private static instance: TaxPassportService;
  private passports: Map<string, GccTaxPassport> = new Map();

  constructor() {
    this.seedCanonicalPassports();
  }

  public static getInstance(): TaxPassportService {
    if (!TaxPassportService.instance) {
      TaxPassportService.instance = new TaxPassportService();
    }
    return TaxPassportService.instance;
  }

  private seedCanonicalPassports(): void {
    const list: GccTaxPassport[] = [
      {
        passportId: 'pass-qa-001',
        entityId: 'e0000000-0000-0000-0000-000000000001',
        entityName: 'GCC Trading & Services W.L.L. (Qatar)',
        jurisdiction: 'QA',
        crNumber: 'CR-DOHA-99882',
        taxRegistrationNumber: 'TIN-QA-9002148',
        taxAuthority: 'General Tax Authority (GTA)',
        portalGateway: 'Dhareeba Portal',
        incorporationDate: '2018-04-12',
        legalForm: 'With Limited Liability (W.L.L.)',
        freeZoneStatus: {
          isFreeZone: false,
          isQualifyingFreeZonePerson: false,
          qualifyingIncomeRatePct: 0,
        },
        taxRegimes: [
          { taxType: 'CIT', status: 'ACTIVE', filingFrequency: 'ANNUAL', lastFiledReturnRef: 'GTA-2025-CIT-99' },
          { taxType: 'WHT', status: 'ACTIVE', filingFrequency: 'MONTHLY', lastFiledReturnRef: 'GTA-WHT-2026-02' },
          { taxType: 'TP', status: 'ACTIVE', filingFrequency: 'ANNUAL', lastFiledReturnRef: 'TP-LF-QA-2025' },
        ],
        withholdingProfile: {
          statutoryServiceRatePct: 5,
          statutoryRoyaltyRatePct: 5,
          activeTreatyCountries: ['GB', 'FR', 'SG', 'DE', 'CH'],
          validTaxResidencyCertificatesCount: 14,
        },
        transferPricingProfile: {
          hasMasterFile: true,
          hasLocalFile: true,
          cbcrApplicable: false,
          documentedIntercompanyTransactionsCount: 6,
        },
        permanentEstablishmentRiskScore: 12,
        openRisksCount: 1,
        openRisksExposureTotal: 15000,
        currency: 'QAR',
        evidenceGraphMerkleRoot: 'merkle-root-qa-passport-991283',
        passportIssuedAt: '2026-01-01T00:00:00Z',
        passportStatus: 'VALID_COMPLIANT',
      },
      {
        passportId: 'pass-ae-002',
        entityId: 'e0000000-0000-0000-0000-000000000002',
        entityName: 'GCC Tech Solutions FZ-LLC (DIFC / ADGM)',
        jurisdiction: 'AE',
        crNumber: 'CR-DIFC-8812',
        taxRegistrationNumber: 'TRN-100293847500003',
        taxAuthority: 'Federal Tax Authority (FTA)',
        portalGateway: 'EmaraTax Electronic Portal',
        incorporationDate: '2020-09-15',
        legalForm: 'Free Zone Limited Liability Company (FZ-LLC)',
        freeZoneStatus: {
          isFreeZone: true,
          freeZoneName: 'Dubai International Financial Centre (DIFC)',
          isQualifyingFreeZonePerson: true,
          qualifyingIncomeRatePct: 100,
        },
        taxRegimes: [
          { taxType: 'CIT', status: 'ACTIVE', filingFrequency: 'ANNUAL', lastFiledReturnRef: 'FTA-CIT-2025-01' },
          { taxType: 'VAT', status: 'ACTIVE', filingFrequency: 'QUARTERLY', lastFiledReturnRef: 'FTA-VAT-2025-Q4' },
          { taxType: 'TP', status: 'ACTIVE', filingFrequency: 'ANNUAL' },
        ],
        withholdingProfile: {
          statutoryServiceRatePct: 0,
          statutoryRoyaltyRatePct: 0,
          activeTreatyCountries: ['GB', 'US', 'FR', 'SG', 'IN', 'JP', 'SA'],
          validTaxResidencyCertificatesCount: 22,
        },
        transferPricingProfile: {
          hasMasterFile: true,
          hasLocalFile: true,
          cbcrApplicable: true,
          documentedIntercompanyTransactionsCount: 18,
        },
        permanentEstablishmentRiskScore: 8,
        openRisksCount: 0,
        openRisksExposureTotal: 0,
        currency: 'AED',
        evidenceGraphMerkleRoot: 'merkle-root-ae-passport-102938',
        passportIssuedAt: '2026-01-01T00:00:00Z',
        passportStatus: 'VALID_COMPLIANT',
      },
      {
        passportId: 'pass-sa-003',
        entityId: 'e0000000-0000-0000-0000-000000000003',
        entityName: 'GCC Operations Saudi Closed Joint Stock Co.',
        jurisdiction: 'SA',
        crNumber: 'CR-1010992834',
        taxRegistrationNumber: 'TIN-300192837400003',
        taxAuthority: 'Zakat, Tax and Customs Authority (ZATCA)',
        portalGateway: 'ZATCA ERAD & FATOORA Phase 2',
        incorporationDate: '2016-02-18',
        legalForm: 'Closed Joint Stock Company (CJSC)',
        freeZoneStatus: {
          isFreeZone: false,
          isQualifyingFreeZonePerson: false,
          qualifyingIncomeRatePct: 0,
        },
        taxRegimes: [
          { taxType: 'CIT', status: 'ACTIVE', filingFrequency: 'ANNUAL', lastFiledReturnRef: 'ZATCA-CIT-2025' },
          { taxType: 'ZAKAT', status: 'ACTIVE', filingFrequency: 'ANNUAL', lastFiledReturnRef: 'ZATCA-ZAKAT-2025' },
          { taxType: 'VAT', status: 'ACTIVE', filingFrequency: 'MONTHLY', lastFiledReturnRef: 'ZATCA-VAT-2026-02' },
          { taxType: 'WHT', status: 'ACTIVE', filingFrequency: 'MONTHLY', lastFiledReturnRef: 'ZATCA-WHT-2026-02' },
          { taxType: 'TP', status: 'ACTIVE', filingFrequency: 'ANNUAL', lastFiledReturnRef: 'ZATCA-TP-2025' },
        ],
        withholdingProfile: {
          statutoryServiceRatePct: 20,
          statutoryRoyaltyRatePct: 15,
          activeTreatyCountries: ['GB', 'FR', 'US', 'AE', 'KW', 'QA'],
          validTaxResidencyCertificatesCount: 9,
        },
        transferPricingProfile: {
          hasMasterFile: true,
          hasLocalFile: true,
          cbcrApplicable: true,
          documentedIntercompanyTransactionsCount: 14,
        },
        permanentEstablishmentRiskScore: 35,
        openRisksCount: 2,
        openRisksExposureTotal: 120000,
        currency: 'SAR',
        evidenceGraphMerkleRoot: 'merkle-root-sa-passport-559182',
        passportIssuedAt: '2026-01-01T00:00:00Z',
        passportStatus: 'REVIEW_REQUIRED',
      },
    ];

    for (const p of list) {
      this.passports.set(p.passportId, p);
      this.passports.set(p.entityId, p);
    }
  }

  public getPassportForEntity(entityId: string): GccTaxPassport | undefined {
    return this.passports.get(entityId);
  }

  public listAllPassports(): GccTaxPassport[] {
    // Unique list by passportId
    const unique = new Map<string, GccTaxPassport>();
    for (const p of this.passports.values()) {
      unique.set(p.passportId, p);
    }
    return Array.from(unique.values());
  }
}

export class GroupTaxMapService {
  private static instance: GroupTaxMapService;

  public static getInstance(): GroupTaxMapService {
    if (!GroupTaxMapService.instance) {
      GroupTaxMapService.instance = new GroupTaxMapService();
    }
    return GroupTaxMapService.instance;
  }

  public getGroupTaxMapTree(): GroupTaxMapNode {
    return {
      id: 'grp-root-01',
      name: 'Al-Futtaim GCC Holdings Ltd. (Holding Group)',
      jurisdiction: 'AE',
      type: 'HOLDING_PARENT',
      ownershipPercentage: 100,
      currency: 'AED',
      annualTaxLiability: 450000,
      openRiskScore: 18,
      children: [
        {
          id: 'grp-node-ae-difc',
          name: 'GCC Tech Solutions FZ-LLC (DIFC / ADGM)',
          jurisdiction: 'AE',
          type: 'FREE_ZONE_SPV',
          ownershipPercentage: 100,
          currency: 'AED',
          annualTaxLiability: 0,
          openRiskScore: 8,
          children: [],
        },
        {
          id: 'grp-node-sa-cjsc',
          name: 'GCC Operations Saudi Closed Joint Stock Co.',
          jurisdiction: 'SA',
          type: 'OPERATING_ENTITY',
          ownershipPercentage: 85,
          currency: 'SAR',
          annualTaxLiability: 1250000,
          openRiskScore: 35,
          children: [],
        },
        {
          id: 'grp-node-qa-wll',
          name: 'GCC Trading & Services W.L.L. (Qatar)',
          jurisdiction: 'QA',
          type: 'OPERATING_ENTITY',
          ownershipPercentage: 100,
          currency: 'QAR',
          annualTaxLiability: 180000,
          openRiskScore: 12,
          children: [],
        },
        {
          id: 'grp-node-kw-ksc',
          name: 'GCC Logistics Kuwait K.S.C.',
          jurisdiction: 'KW',
          type: 'OPERATING_ENTITY',
          ownershipPercentage: 70,
          currency: 'KWD',
          annualTaxLiability: 45000,
          openRiskScore: 15,
          children: [],
        },
        {
          id: 'grp-node-bh-spc',
          name: 'GCC Regional Holding SPC (Bahrain)',
          jurisdiction: 'BH',
          type: 'REGIONAL_HQ',
          ownershipPercentage: 100,
          currency: 'BHD',
          annualTaxLiability: 25000,
          openRiskScore: 10,
          children: [],
        },
        {
          id: 'grp-node-om-llc',
          name: 'GCC Energy & Services LLC (Oman)',
          jurisdiction: 'OM',
          type: 'OPERATING_ENTITY',
          ownershipPercentage: 90,
          currency: 'OMR',
          annualTaxLiability: 95000,
          openRiskScore: 14,
          children: [],
        },
      ],
    };
  }
}
