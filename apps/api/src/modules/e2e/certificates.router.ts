import { Router, Request, Response, RequestHandler } from 'express';
import crypto from 'crypto';
import { SqlitePlatformStore, sha256Hex } from '../../persistence/SqlitePlatformStore';
import { generateCertificatePdfBytes } from './certificate-pdf';

interface E2EAuthUser {
  id: string;
  email: string;
  fullName: string;
  tenantId: string;
  role: string;
  permissions: string[];
}

interface E2ERequest extends Request {
  e2eUser?: E2EAuthUser;
}

const MAX_BRANDING_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_IMAGE_DIMENSION_PX = 2048;
const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const VALID_CERT_TYPES = new Set([
  'TAX_RESIDENCY',
  'VAT_REGISTRATION',
  'TAX_COMPLIANCE',
  'GOOD_STANDING',
  'WITHHOLDING_TAX',
]);
const VALID_COUNTRIES = new Set(['AE', 'SA', 'QA', 'BH', 'OM', 'KW']);
const VALID_LANGUAGES = new Set(['en', 'ar']);

function validateImageMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function parseImageDimensions(buffer: Buffer): { width: number; height: number } | null {
  if (buffer.length < 24) return null;
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    // PNG: IHDR width/height at bytes 16-23 (big-endian)
    return {
      width: buffer.readUInt32BE(16),
      height: buffer.readUInt32BE(20),
    };
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    // JPEG: scan segments for SOF markers
    let i = 2;
    while (i < buffer.length - 1) {
      if (buffer[i] !== 0xff) break;
      const marker = buffer[i + 1];
      if ((marker >= 0xc0 && marker <= 0xcf) && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        if (i + 9 >= buffer.length) return null;
        const height = buffer.readUInt16BE(i + 5);
        const width = buffer.readUInt16BE(i + 7);
        return { width, height };
      }
      if (i + 5 > buffer.length) break;
      const segLen = buffer.readUInt16BE(i + 2);
      i += 2 + segLen;
    }
    return null;
  }
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    // WebP: VP8/VP8L/VP8X headers
    const fourcc = buffer.subarray(12, 16).toString('ascii');
    if (fourcc === 'VP8 ') {
      if (buffer.length < 30) return null;
      const width = buffer.readUInt16LE(26) & 0x3fff;
      const height = buffer.readUInt16LE(28) & 0x3fff;
      return { width, height };
    }
    if (fourcc === 'VP8L') {
      if (buffer.length < 21) return null;
      const bits = buffer.readUInt32LE(21);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >> 14) & 0x3fff) + 1;
      return { width, height };
    }
    if (fourcc === 'VP8X') {
      if (buffer.length < 30) return null;
      const width = buffer.readUInt32LE(26) + 1;
      const height = buffer.readUInt32LE(30) + 1;
      return { width, height };
    }
    return null;
  }
  return null;
}

function validateImageDimensions(buffer: Buffer, mimeType: string): { ok: boolean; message?: string } {
  const dims = parseImageDimensions(buffer);
  if (!dims) return { ok: true }; // cannot determine; don't block on unknown
  if (dims.width > MAX_IMAGE_DIMENSION_PX || dims.height > MAX_IMAGE_DIMENSION_PX) {
    return {
      ok: false,
      message: `Image dimensions (${dims.width}×${dims.height} px) exceed the maximum allowed size of ${MAX_IMAGE_DIMENSION_PX}×${MAX_IMAGE_DIMENSION_PX} px.`,
    };
  }
  return { ok: true };
}

function canManageCertificateBranding(user: E2EAuthUser): boolean {
  const role = String(user.role || '').toUpperCase();
  if (role === 'SUPER_ADMIN' || role === 'COMPANY_ADMIN' || role === 'ADMIN') {
    return true;
  }
  const perms = new Set(user.permissions || []);
  return (
    perms.has('admin.tenant.manage') ||
    perms.has('admin.users.manage') ||
    perms.has('admin.roles.manage') ||
    perms.has('admin:all')
  );
}

function sanitizeFileName(raw: string, fallback: string): string {
  const cleaned = String(raw || fallback)
    .replace(/^.*[\\/]/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 120);
  return cleaned || fallback;
}

function sendErr(res: Response, statusCode: number, code: string, message: string) {
  res.status(statusCode).json({
    success: false,
    error: { code, message, statusCode },
  });
}

function ensureCertificateTables(store: SqlitePlatformStore) {
  store.db.exec(`
    CREATE TABLE IF NOT EXISTS e2e_certificate_branding (
      tenant_id TEXT PRIMARY KEY,
      seal_storage_key TEXT,
      seal_file_name TEXT,
      seal_mime_type TEXT,
      seal_size_bytes INTEGER,
      seal_sha256 TEXT,
      seal_encrypted INTEGER DEFAULT 0,
      seal_iv TEXT,
      seal_tag TEXT,
      seal_updated_by TEXT,
      seal_updated_at TEXT,
      signature_storage_key TEXT,
      signature_file_name TEXT,
      signature_mime_type TEXT,
      signature_size_bytes INTEGER,
      signature_sha256 TEXT,
      signature_encrypted INTEGER DEFAULT 0,
      signature_iv TEXT,
      signature_tag TEXT,
      signature_updated_by TEXT,
      signature_updated_at TEXT,
      signatory_name_en TEXT,
      signatory_name_ar TEXT,
      signatory_title_en TEXT,
      signatory_title_ar TEXT
    );

    CREATE TABLE IF NOT EXISTS e2e_certificates (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      legal_entity_id TEXT,
      certificate_number TEXT NOT NULL,
      certificate_type TEXT NOT NULL,
      title_en TEXT NOT NULL,
      title_ar TEXT NOT NULL,
      entity_name_en TEXT NOT NULL,
      entity_name_ar TEXT NOT NULL,
      country_code TEXT NOT NULL,
      authority_name_en TEXT NOT NULL,
      authority_name_ar TEXT NOT NULL,
      tax_registration_number TEXT,
      issue_date TEXT NOT NULL,
      expiry_date TEXT NOT NULL,
      fiscal_period TEXT,
      status TEXT NOT NULL DEFAULT 'ISSUED',
      verification_hash TEXT,
      last_downloaded_lang TEXT,
      last_downloaded_at TEXT,
      created_by TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_e2e_certificates_tenant
      ON e2e_certificates (tenant_id, created_at DESC);
  `);
}

function seedDefaultCertificatesForTenant(store: SqlitePlatformStore, tenantId: string, createdBy: string) {
  const countRow = store.db
    .prepare(`SELECT COUNT(*) AS cnt FROM e2e_certificates WHERE tenant_id = ?`)
    .get(tenantId) as { cnt: number };
  if (countRow && countRow.cnt > 0) return;

  const now = new Date().toISOString();
  const seeds = [
    {
      certificateNumber: 'FTA-TRC-2026-00841',
      certificateType: 'TAX_RESIDENCY',
      titleEn: 'Tax Residency Certificate (TRC)',
      titleAr: 'شهادة الإقامة الضريبية',
      entityNameEn: 'Gulf Holdings LLC',
      entityNameAr: 'شركة الخليج القابضة ذ.م.م',
      countryCode: 'AE',
      authorityNameEn: 'Federal Tax Authority (EmaraTax)',
      authorityNameAr: 'الهيئة الاتحادية للضرائب (إمارات تاكس)',
      taxRegistrationNumber: '100458923100003',
      issueDate: '2026-01-15',
      expiryDate: '2027-01-14',
      fiscalPeriod: 'FY 2026',
      status: 'ACTIVE',
    },
    {
      certificateNumber: 'ZATCA-VAT-2026-11904',
      certificateType: 'VAT_REGISTRATION',
      titleEn: 'Value Added Tax Registration Certificate',
      titleAr: 'شهادة تسجيل ضريبة القيمة المضافة',
      entityNameEn: 'Gulf Industrial Ventures Co.',
      entityNameAr: 'شركة الخليج للمشاريع الصناعية',
      countryCode: 'SA',
      authorityNameEn: 'Zakat, Tax and Customs Authority (ZATCA)',
      authorityNameAr: 'هيئة الزكاة والضريبة والجمارك',
      taxRegistrationNumber: '310482910400003',
      issueDate: '2026-02-01',
      expiryDate: '2027-01-31',
      fiscalPeriod: 'FY 2026',
      status: 'ACTIVE',
    },
    {
      certificateNumber: 'GTA-COMP-2026-00327',
      certificateType: 'TAX_COMPLIANCE',
      titleEn: 'Tax Compliance & Clearance Certificate',
      titleAr: 'شهادة الالتزام الضريبي وإبراء الذمة',
      entityNameEn: 'Al Noor Advisory Partners WLL',
      entityNameAr: 'شركة النور للشراكة الاستشارية ذ.م.م',
      countryCode: 'QA',
      authorityNameEn: 'General Tax Authority (Dhareeba)',
      authorityNameAr: 'الهيئة العامة للضرائب (ضريبة)',
      taxRegistrationNumber: '20094812031',
      issueDate: '2026-03-10',
      expiryDate: '2027-03-09',
      fiscalPeriod: 'FY 2026',
      status: 'ISSUED',
    },
    {
      certificateNumber: 'OTA-WHT-2026-00512',
      certificateType: 'WITHHOLDING_TAX',
      titleEn: 'Withholding Tax Exemption Certificate',
      titleAr: 'شهادة الإعفاء من ضريبة الاستقطاع',
      entityNameEn: 'Muscat Maritime Logistics SAOC',
      entityNameAr: 'شركة مسقط للخدمات اللوجستية البحرية ش.م.ع.م',
      countryCode: 'OM',
      authorityNameEn: 'Oman Tax Authority (OTA)',
      authorityNameAr: 'جهاز الضرائب بسلطنة عُمان',
      taxRegistrationNumber: 'OM1100492817',
      issueDate: '2026-04-05',
      expiryDate: '2027-04-04',
      fiscalPeriod: 'FY 2026',
      status: 'ACTIVE',
    },
  ];

  const stmt = store.db.prepare(`
    INSERT INTO e2e_certificates (
      id, tenant_id, legal_entity_id, certificate_number, certificate_type,
      title_en, title_ar, entity_name_en, entity_name_ar, country_code,
      authority_name_en, authority_name_ar, tax_registration_number,
      issue_date, expiry_date, fiscal_period, status, verification_hash,
      created_by, created_at
    ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const s of seeds) {
    const id = `cert-${crypto.randomUUID()}`;
    const verificationHash = sha256Hex(`${tenantId}:${s.certificateNumber}:${s.countryCode}:${s.issueDate}`).slice(0, 16).toUpperCase();
    stmt.run(
      id,
      tenantId,
      s.certificateNumber,
      s.certificateType,
      s.titleEn,
      s.titleAr,
      s.entityNameEn,
      s.entityNameAr,
      s.countryCode,
      s.authorityNameEn,
      s.authorityNameAr,
      s.taxRegistrationNumber,
      s.issueDate,
      s.expiryDate,
      s.fiscalPeriod,
      s.status,
      verificationHash,
      createdBy,
      now
    );
  }
}

function readBrandingAssetDataUrl(
  store: SqlitePlatformStore,
  row: any,
  asset: 'seal' | 'signature'
): string | null {
  if (!row) return null;
  const key = asset === 'seal' ? row.seal_storage_key : row.signature_storage_key;
  const mime = asset === 'seal' ? row.seal_mime_type : row.signature_mime_type;
  const encrypted = asset === 'seal' ? row.seal_encrypted : row.signature_encrypted;
  const iv = asset === 'seal' ? row.seal_iv : row.signature_iv;
  const tag = asset === 'seal' ? row.seal_tag : row.signature_tag;
  if (!key || !mime) return null;
  try {
    const buf = store.readVaultFile(key, { encrypted, iv, tag });
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

function mapCertificateRow(r: any) {
  return {
    id: r.id,
    tenantId: r.tenant_id,
    legalEntityId: r.legal_entity_id,
    certificateNumber: r.certificate_number,
    certificateType: r.certificate_type,
    titleEn: r.title_en,
    titleAr: r.title_ar,
    entityNameEn: r.entity_name_en,
    entityNameAr: r.entity_name_ar,
    countryCode: r.country_code,
    authorityNameEn: r.authority_name_en,
    authorityNameAr: r.authority_name_ar,
    taxRegistrationNumber: r.tax_registration_number,
    issueDate: r.issue_date,
    expiryDate: r.expiry_date,
    fiscalPeriod: r.fiscal_period,
    status: r.status,
    verificationHash: r.verification_hash,
    lastDownloadedLang: r.last_downloaded_lang,
    lastDownloadedAt: r.last_downloaded_at,
    createdAt: r.created_at,
  };
}

function mapBrandingMeta(row: any, canManage: boolean) {
  return {
    canManageBranding: canManage,
    seal: row?.seal_storage_key
      ? {
          fileName: row.seal_file_name,
          mimeType: row.seal_mime_type,
          sizeBytes: row.seal_size_bytes,
          sha256: row.seal_sha256,
          updatedBy: row.seal_updated_by,
          updatedAt: row.seal_updated_at,
          url: '/api/v1/e2e/certificates/branding/seal',
        }
      : null,
    signature: row?.signature_storage_key
      ? {
          fileName: row.signature_file_name,
          mimeType: row.signature_mime_type,
          sizeBytes: row.signature_size_bytes,
          sha256: row.signature_sha256,
          updatedBy: row.signature_updated_by,
          updatedAt: row.signature_updated_at,
          url: '/api/v1/e2e/certificates/branding/signature',
        }
      : null,
    signatory: {
      nameEn: row?.signatory_name_en || '',
      nameAr: row?.signatory_name_ar || '',
      titleEn: row?.signatory_title_en || '',
      titleAr: row?.signatory_title_ar || '',
    },
  };
}

export function registerCertificateRoutes(
  router: Router,
  store: SqlitePlatformStore,
  requirePerm: (perm: string) => RequestHandler
) {
  ensureCertificateTables(store);

  // List certificates for current tenant
  router.get('/certificates', requirePerm('certificates.read'), (req: E2ERequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      seedDefaultCertificatesForTenant(store, u.tenantId, u.id);
      const rows = store.db
        .prepare(`SELECT * FROM e2e_certificates WHERE tenant_id = ? ORDER BY created_at DESC`)
        .all(u.tenantId) as any[];
      res.json({ success: true, data: rows.map(mapCertificateRow) });
    } catch (err: any) {
      sendErr(res, Number(err?.statusCode || 500), err?.code || 'CERTIFICATES_FETCH_ERROR', err?.message || 'Failed to load certificates.');
    }
  });

  // Create a new certificate record
  router.post('/certificates', requirePerm('certificates.create'), (req: E2ERequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const body = req.body || {};
      const certificateNumber = String(body.certificateNumber || '').trim();
      const certificateType = String(body.certificateType || 'TAX_COMPLIANCE').toUpperCase();
      const titleEn = String(body.titleEn || '').trim();
      const titleAr = String(body.titleAr || '').trim();
      const entityNameEn = String(body.entityNameEn || '').trim();
      const entityNameAr = String(body.entityNameAr || '').trim();
      const countryCode = String(body.countryCode || 'AE').toUpperCase();
      const authorityNameEn = String(body.authorityNameEn || '').trim();
      const authorityNameAr = String(body.authorityNameAr || '').trim();
      const taxRegistrationNumber = String(body.taxRegistrationNumber || '').trim();
      const issueDate = String(body.issueDate || new Date().toISOString().slice(0, 10)).trim();
      const expiryDate = String(body.expiryDate || '').trim();
      const fiscalPeriod = String(body.fiscalPeriod || 'FY 2026').trim();

      if (!certificateNumber || !titleEn || !titleAr || !entityNameEn || !entityNameAr || !expiryDate) {
        return sendErr(
          res,
          400,
          'VALIDATION_ERROR',
          'certificateNumber, titleEn, titleAr, entityNameEn, entityNameAr, and expiryDate are required.'
        );
      }
      if (!VALID_CERT_TYPES.has(certificateType)) {
        return sendErr(res, 400, 'INVALID_CERTIFICATE_TYPE', `Unsupported certificate type '${certificateType}'.`);
      }
      if (!VALID_COUNTRIES.has(countryCode)) {
        return sendErr(res, 400, 'INVALID_COUNTRY_CODE', `Unsupported GCC country code '${countryCode}'.`);
      }

      const id = `cert-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      const verificationHash = sha256Hex(`${u.tenantId}:${certificateNumber}:${countryCode}:${issueDate}`).slice(0, 16).toUpperCase();

      store.db
        .prepare(
          `INSERT INTO e2e_certificates (
            id, tenant_id, legal_entity_id, certificate_number, certificate_type,
            title_en, title_ar, entity_name_en, entity_name_ar, country_code,
            authority_name_en, authority_name_ar, tax_registration_number,
            issue_date, expiry_date, fiscal_period, status, verification_hash,
            created_by, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ISSUED', ?, ?, ?)`
        )
        .run(
          id,
          u.tenantId,
          body.legalEntityId ? String(body.legalEntityId) : null,
          certificateNumber,
          certificateType,
          titleEn,
          titleAr,
          entityNameEn,
          entityNameAr,
          countryCode,
          authorityNameEn || 'Federal Tax Authority',
          authorityNameAr || 'الهيئة الاتحادية للضرائب',
          taxRegistrationNumber || null,
          issueDate,
          expiryDate,
          fiscalPeriod,
          verificationHash,
          u.id,
          now
        );

      store.appendAudit(u.tenantId, u.id, u.role, 'CERTIFICATE_CREATED', 'CERTIFICATE', id, {
        certificateNumber,
        certificateType,
        countryCode,
      });

      const created = store.db.prepare(`SELECT * FROM e2e_certificates WHERE id = ? AND tenant_id = ?`).get(id, u.tenantId);
      res.status(201).json({ success: true, data: mapCertificateRow(created) });
    } catch (err: any) {
      sendErr(res, Number(err?.statusCode || 500), err?.code || 'CERTIFICATE_CREATE_ERROR', err?.message || 'Failed to create certificate.');
    }
  });

  // Get branding metadata (seal + signature + signatory)
  router.get('/certificates/branding', requirePerm('certificates.read'), (req: E2ERequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const row = store.db
        .prepare(`SELECT * FROM e2e_certificate_branding WHERE tenant_id = ?`)
        .get(u.tenantId) as any;
      res.json({ success: true, data: mapBrandingMeta(row, canManageCertificateBranding(u)) });
    } catch (err: any) {
      sendErr(res, Number(err?.statusCode || 500), err?.code || 'BRANDING_FETCH_ERROR', err?.message || 'Failed to load certificate branding.');
    }
  });

  // Fetch decrypted seal or signature asset
  router.get('/certificates/branding/:asset', requirePerm('certificates.read'), (req: E2ERequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const asset = String(req.params.asset || '').toLowerCase();
      if (asset !== 'seal' && asset !== 'signature') {
        return sendErr(res, 400, 'INVALID_ASSET', "Asset must be 'seal' or 'signature'.");
      }
      const row = store.db
        .prepare(`SELECT * FROM e2e_certificate_branding WHERE tenant_id = ?`)
        .get(u.tenantId) as any;
      const key = asset === 'seal' ? row?.seal_storage_key : row?.signature_storage_key;
      const mime = asset === 'seal' ? row?.seal_mime_type : row?.signature_mime_type;
      const encrypted = asset === 'seal' ? row?.seal_encrypted : row?.signature_encrypted;
      const iv = asset === 'seal' ? row?.seal_iv : row?.signature_iv;
      const tag = asset === 'seal' ? row?.seal_tag : row?.signature_tag;
      if (!key || !mime) {
        return sendErr(res, 404, 'ASSET_NOT_FOUND', `No company ${asset} uploaded yet.`);
      }
      const buffer = store.readVaultFile(key, { encrypted, iv, tag });
      if (req.query.format === 'dataurl') {
        return res.json({
          success: true,
          data: { dataUrl: `data:${mime};base64,${buffer.toString('base64')}`, mimeType: mime },
        });
      }
      res.setHeader('Content-Type', mime);
      res.setHeader('Cache-Control', 'private, max-age=60');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(buffer);
    } catch (err: any) {
      sendErr(res, Number(err?.statusCode || 500), err?.code || 'BRANDING_ASSET_ERROR', err?.message || 'Failed to read branding asset.');
    }
  });

  // Admin-only: Update signatory metadata
  router.put('/certificates/branding/signatory', requirePerm('certificates.update'), (req: E2ERequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      if (!canManageCertificateBranding(u)) {
        return sendErr(res, 403, 'FORBIDDEN', 'Only tenant administrators can update certificate signatory details.');
      }
      const body = req.body || {};
      const nameEn = String(body.nameEn || '').trim().slice(0, 120);
      const nameAr = String(body.nameAr || '').trim().slice(0, 120);
      const titleEn = String(body.titleEn || '').trim().slice(0, 120);
      const titleAr = String(body.titleAr || '').trim().slice(0, 120);

      store.db
        .prepare(
          `INSERT INTO e2e_certificate_branding (tenant_id, signatory_name_en, signatory_name_ar, signatory_title_en, signatory_title_ar)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(tenant_id) DO UPDATE SET
             signatory_name_en = excluded.signatory_name_en,
             signatory_name_ar = excluded.signatory_name_ar,
             signatory_title_en = excluded.signatory_title_en,
             signatory_title_ar = excluded.signatory_title_ar`
        )
        .run(u.tenantId, nameEn, nameAr, titleEn, titleAr);

      store.appendAudit(u.tenantId, u.id, u.role, 'CERTIFICATE_SIGNATORY_UPDATED', 'CERTIFICATE_BRANDING', u.tenantId, {
        nameEn,
        titleEn,
      });

      const updated = store.db
        .prepare(`SELECT * FROM e2e_certificate_branding WHERE tenant_id = ?`)
        .get(u.tenantId) as any;
      res.json({ success: true, data: mapBrandingMeta(updated, true) });
    } catch (err: any) {
      sendErr(res, Number(err?.statusCode || 500), err?.code || 'SIGNATORY_UPDATE_ERROR', err?.message || 'Failed to update signatory.');
    }
  });

  // Admin-only: Upload company seal or signature image
  router.post('/certificates/branding/:asset', requirePerm('certificates.create'), (req: E2ERequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      if (!canManageCertificateBranding(u)) {
        return sendErr(res, 403, 'FORBIDDEN', 'Only tenant administrators can upload the company seal or signature.');
      }

      const asset = String(req.params.asset || '').toLowerCase();
      if (asset !== 'seal' && asset !== 'signature') {
        return sendErr(res, 400, 'INVALID_ASSET', "Asset must be 'seal' or 'signature'.");
      }

      const mimeType = String(req.body?.mimeType || '').toLowerCase().trim();
      const rawFileName = String(req.body?.fileName || `${asset}.png`);
      const fileName = sanitizeFileName(rawFileName, `${asset}.png`);
      const contentBase64 = String(req.body?.contentBase64 || '').trim();

      if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
        return sendErr(
          res,
          400,
          'UNSUPPORTED_IMAGE_FORMAT',
          `Unsupported image format '${mimeType}'. Accepted formats: PNG, JPEG, WebP.`
        );
      }

      if (!contentBase64) {
        return sendErr(res, 400, 'EMPTY_FILE', 'Image data (contentBase64) is required.');
      }

      const cleanBase64 = contentBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
      const buffer = Buffer.from(cleanBase64, 'base64');
      if (buffer.length === 0) {
        return sendErr(res, 400, 'EMPTY_FILE', 'Decoded image file is empty.');
      }
      if (buffer.length > MAX_BRANDING_IMAGE_BYTES) {
        return sendErr(
          res,
          400,
          'FILE_TOO_LARGE',
          `Image exceeds the maximum allowed size of ${MAX_BRANDING_IMAGE_BYTES / (1024 * 1024)} MB.`
        );
      }
      if (!validateImageMagicBytes(buffer, mimeType)) {
        return sendErr(
          res,
          400,
          'FILE_SIGNATURE_MISMATCH',
          `Uploaded file binary signature does not match declared MIME type '${mimeType}'.`
        );
      }

      const dimensionCheck = validateImageDimensions(buffer, mimeType);
      if (!dimensionCheck.ok) {
        return sendErr(res, 400, 'IMAGE_TOO_LARGE', dimensionCheck.message || 'Image dimensions exceed the allowed limit.');
      }

      const sha256 = sha256Hex(buffer);
      const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
      const storageKey = `tenants/${u.tenantId}/certificate-branding/${asset}-${crypto.randomUUID()}.${ext}`;
      const vaultMeta = store.saveVaultFile(storageKey, buffer);
      const now = new Date().toISOString();

      if (asset === 'seal') {
        store.db
          .prepare(
            `INSERT INTO e2e_certificate_branding (
               tenant_id, seal_storage_key, seal_file_name, seal_mime_type, seal_size_bytes,
               seal_sha256, seal_encrypted, seal_iv, seal_tag, seal_updated_by, seal_updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(tenant_id) DO UPDATE SET
               seal_storage_key = excluded.seal_storage_key,
               seal_file_name = excluded.seal_file_name,
               seal_mime_type = excluded.seal_mime_type,
               seal_size_bytes = excluded.seal_size_bytes,
               seal_sha256 = excluded.seal_sha256,
               seal_encrypted = excluded.seal_encrypted,
               seal_iv = excluded.seal_iv,
               seal_tag = excluded.seal_tag,
               seal_updated_by = excluded.seal_updated_by,
               seal_updated_at = excluded.seal_updated_at`
          )
          .run(u.tenantId, storageKey, fileName, mimeType, buffer.length, sha256, vaultMeta.encrypted ? 1 : 0, vaultMeta.iv, vaultMeta.tag, u.id, now);
      } else {
        store.db
          .prepare(
            `INSERT INTO e2e_certificate_branding (
               tenant_id, signature_storage_key, signature_file_name, signature_mime_type, signature_size_bytes,
               signature_sha256, signature_encrypted, signature_iv, signature_tag, signature_updated_by, signature_updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(tenant_id) DO UPDATE SET
               signature_storage_key = excluded.signature_storage_key,
               signature_file_name = excluded.signature_file_name,
               signature_mime_type = excluded.signature_mime_type,
               signature_size_bytes = excluded.signature_size_bytes,
               signature_sha256 = excluded.signature_sha256,
               signature_encrypted = excluded.signature_encrypted,
               signature_iv = excluded.signature_iv,
               signature_tag = excluded.signature_tag,
               signature_updated_by = excluded.signature_updated_by,
               signature_updated_at = excluded.signature_updated_at`
          )
          .run(u.tenantId, storageKey, fileName, mimeType, buffer.length, sha256, vaultMeta.encrypted ? 1 : 0, vaultMeta.iv, vaultMeta.tag, u.id, now);
      }

      store.appendAudit(u.tenantId, u.id, u.role, 'CERTIFICATE_BRANDING_UPDATED', 'CERTIFICATE_BRANDING', u.tenantId, {
        asset,
        fileName,
        mimeType,
        sizeBytes: buffer.length,
        sha256,
        encryptedAtRest: vaultMeta.encrypted,
      });

      const updated = store.db
        .prepare(`SELECT * FROM e2e_certificate_branding WHERE tenant_id = ?`)
        .get(u.tenantId) as any;

      res.status(201).json({ success: true, data: mapBrandingMeta(updated, true) });
    } catch (err: any) {
      sendErr(res, Number(err?.statusCode || 500), err?.code || 'BRANDING_UPLOAD_ERROR', err?.message || 'Failed to upload image.');
    }
  });

  // Admin-only: Remove company seal or signature
  router.delete('/certificates/branding/:asset', requirePerm('certificates.update'), (req: E2ERequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      if (!canManageCertificateBranding(u)) {
        return sendErr(res, 403, 'FORBIDDEN', 'Only tenant administrators can remove the company seal or signature.');
      }
      const asset = String(req.params.asset || '').toLowerCase();
      if (asset !== 'seal' && asset !== 'signature') {
        return sendErr(res, 400, 'INVALID_ASSET', "Asset must be 'seal' or 'signature'.");
      }

      if (asset === 'seal') {
        store.db
          .prepare(
            `UPDATE e2e_certificate_branding
             SET seal_storage_key = NULL, seal_file_name = NULL, seal_mime_type = NULL,
                 seal_size_bytes = NULL, seal_sha256 = NULL, seal_encrypted = 0,
                 seal_iv = NULL, seal_tag = NULL, seal_updated_by = ?, seal_updated_at = ?
             WHERE tenant_id = ?`
          )
          .run(u.id, new Date().toISOString(), u.tenantId);
      } else {
        store.db
          .prepare(
            `UPDATE e2e_certificate_branding
             SET signature_storage_key = NULL, signature_file_name = NULL, signature_mime_type = NULL,
                 signature_size_bytes = NULL, signature_sha256 = NULL, signature_encrypted = 0,
                 signature_iv = NULL, signature_tag = NULL, signature_updated_by = ?, signature_updated_at = ?
             WHERE tenant_id = ?`
          )
          .run(u.id, new Date().toISOString(), u.tenantId);
      }

      store.appendAudit(u.tenantId, u.id, u.role, 'CERTIFICATE_BRANDING_DELETED', 'CERTIFICATE_BRANDING', u.tenantId, {
        asset,
      });

      const updated = store.db
        .prepare(`SELECT * FROM e2e_certificate_branding WHERE tenant_id = ?`)
        .get(u.tenantId) as any;
      res.json({ success: true, data: mapBrandingMeta(updated, true) });
    } catch (err: any) {
      sendErr(res, Number(err?.statusCode || 500), err?.code || 'BRANDING_DELETE_ERROR', err?.message || 'Failed to remove asset.');
    }
  });

  // Generate certificate from template in REQUIRED chosen language ('en' | 'ar')
  router.post('/certificates/:id/generate', requirePerm('certificates.export'), (req: E2ERequest, res: Response) => {
    try {
      const u = req.e2eUser!;
      const language = String(req.body?.language || '').toLowerCase().trim();
      if (!VALID_LANGUAGES.has(language)) {
        return sendErr(
          res,
          400,
          'LANGUAGE_REQUIRED',
          "A certificate language ('en' or 'ar') must be explicitly selected before generating the certificate."
        );
      }

      const cert = store.db
        .prepare(`SELECT * FROM e2e_certificates WHERE id = ? AND tenant_id = ?`)
        .get(req.params.id, u.tenantId) as any;
      if (!cert) {
        return sendErr(res, 404, 'CERTIFICATE_NOT_FOUND', 'Certificate not found.');
      }

      const now = new Date().toISOString();
      store.db
        .prepare(`UPDATE e2e_certificates SET last_downloaded_lang = ?, last_downloaded_at = ? WHERE id = ? AND tenant_id = ?`)
        .run(language, now, cert.id, u.tenantId);

      const brandingRow = store.db
        .prepare(`SELECT * FROM e2e_certificate_branding WHERE tenant_id = ?`)
        .get(u.tenantId) as any;

      const sealDataUrl = readBrandingAssetDataUrl(store, brandingRow, 'seal');
      const signatureDataUrl = readBrandingAssetDataUrl(store, brandingRow, 'signature');

      const missingSeal = !sealDataUrl;
      const missingSignature = !signatureDataUrl;
      const authorisedMissing = String(req.body?.authoriseMissing || '').toLowerCase() === 'true'
        && canManageCertificateBranding(u);

      if ((missingSeal || missingSignature) && !authorisedMissing) {
        store.appendAudit(u.tenantId, u.id, u.role, 'CERTIFICATE_GENERATION_BLOCKED', 'CERTIFICATE', cert.id, {
          certificateNumber: cert.certificate_number,
          language,
          missingSeal,
          missingSignature,
          reason: 'SEAL_OR_SIGNATURE_MISSING',
        });
        return sendErr(
          res,
          409,
          'SEAL_OR_SIGNATURE_REQUIRED',
          missingSeal && missingSignature
            ? 'Company seal and authorised signature must both be uploaded before generating the certificate.'
            : missingSeal
            ? 'Company seal must be uploaded before generating the certificate.'
            : 'Authorized signature must be uploaded before generating the certificate.'
        );
      }

      store.appendAudit(u.tenantId, u.id, u.role, 'CERTIFICATE_GENERATED', 'CERTIFICATE', cert.id, {
        certificateNumber: cert.certificate_number,
        language,
        hasSeal: Boolean(sealDataUrl),
        hasSignature: Boolean(signatureDataUrl),
        authorisedMissing: Boolean(authorisedMissing),
      });

      const updatedCert = store.db
        .prepare(`SELECT * FROM e2e_certificates WHERE id = ? AND tenant_id = ?`)
        .get(cert.id, u.tenantId) as any;

      const pdfPayload = {
        certificate: mapCertificateRow(updatedCert),
        language: language as 'en' | 'ar',
        generatedAt: now,
        branding: {
          sealDataUrl,
          signatureDataUrl,
          signatory: {
            nameEn: brandingRow?.signatory_name_en || '',
            nameAr: brandingRow?.signatory_name_ar || '',
            titleEn: brandingRow?.signatory_title_en || '',
            titleAr: brandingRow?.signatory_title_ar || '',
          },
        },
      };

      const pdfBytes = generateCertificatePdfBytes(pdfPayload);
      const pdfDataUrl = `data:application/pdf;base64,${Buffer.from(pdfBytes).toString('base64')}`;

      res.json({
        success: true,
        data: {
          ...pdfPayload,
          pdfDataUrl,
        },
      });
    } catch (err: any) {
      sendErr(res, Number(err?.statusCode || 500), err?.code || 'CERTIFICATE_GENERATE_ERROR', err?.message || 'Failed to generate certificate.');
    }
  });
}
