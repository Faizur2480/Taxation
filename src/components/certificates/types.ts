export type CertificateLanguage = 'en' | 'ar';

export type CertificateType =
  | 'TAX_RESIDENCY'
  | 'VAT_REGISTRATION'
  | 'TAX_COMPLIANCE'
  | 'GOOD_STANDING'
  | 'WITHHOLDING_TAX';

export interface CertificateRecord {
  id: string;
  tenantId: string;
  legalEntityId?: string | null;
  certificateNumber: string;
  certificateType: CertificateType;
  titleEn: string;
  titleAr: string;
  entityNameEn: string;
  entityNameAr: string;
  countryCode: 'AE' | 'SA' | 'QA' | 'BH' | 'OM' | 'KW';
  authorityNameEn: string;
  authorityNameAr: string;
  taxRegistrationNumber?: string | null;
  issueDate: string;
  expiryDate: string;
  fiscalPeriod?: string | null;
  status: string;
  verificationHash?: string | null;
  lastDownloadedLang?: CertificateLanguage | null;
  lastDownloadedAt?: string | null;
  createdAt: string;
}

export interface BrandingAssetMeta {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  updatedBy?: string | null;
  updatedAt?: string | null;
  url: string;
}

export interface CertificateSignatory {
  nameEn: string;
  nameAr: string;
  titleEn: string;
  titleAr: string;
}

export interface CertificateBrandingMeta {
  canManageBranding: boolean;
  seal: BrandingAssetMeta | null;
  signature: BrandingAssetMeta | null;
  signatory: CertificateSignatory;
}

export interface CertificateGenerationPayload {
  certificate: CertificateRecord;
  language: CertificateLanguage;
  generatedAt: string;
  branding: {
    sealDataUrl: string | null;
    signatureDataUrl: string | null;
    signatory: CertificateSignatory;
  };
}
