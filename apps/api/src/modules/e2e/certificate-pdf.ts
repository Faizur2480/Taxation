import { jsPDF } from 'jspdf';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const ArabicReshaper = require('arabic-reshaper');

const FONT_DIR = path.join(process.cwd(), 'src', 'components', 'certificates', 'fonts');

function loadFontBase64(fileName: string): string {
  const filePath = path.join(FONT_DIR, fileName);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Certificate font not found: ${filePath}`);
  }
  return fs.readFileSync(filePath).toString('latin1');
}

function shapeArabic(text: string): string {
  const reshaped = ArabicReshaper.convertArabic(text);
  return [...reshaped].reverse().join('');
}

interface CertificateSignatory {
  nameEn: string;
  nameAr: string;
  titleEn: string;
  titleAr: string;
}

interface CertificateBranding {
  sealDataUrl: string | null;
  signatureDataUrl: string | null;
  signatory: CertificateSignatory;
}

interface CertificateRecord {
  certificateNumber: string;
  certificateType: string;
  titleEn: string;
  titleAr: string;
  entityNameEn: string;
  entityNameAr: string;
  countryCode: string;
  authorityNameEn: string;
  authorityNameAr: string;
  taxRegistrationNumber?: string | null;
  issueDate: string;
  expiryDate: string;
  fiscalPeriod?: string | null;
  status: string;
  verificationHash?: string | null;
}

interface CertificatePdfPayload {
  certificate: CertificateRecord;
  language: 'en' | 'ar';
  generatedAt: string;
  branding: CertificateBranding;
}

const COUNTRY_NAMES: Record<string, { en: string; ar: string }> = {
  AE: { en: 'United Arab Emirates', ar: 'الإمارات العربية المتحدة' },
  SA: { en: 'Kingdom of Saudi Arabia', ar: 'المملكة العربية السعودية' },
  QA: { en: 'State of Qatar', ar: 'دولة قطر' },
  BH: { en: 'Kingdom of Bahrain', ar: 'مملكة البحرين' },
  OM: { en: 'Sultanate of Oman', ar: 'سلطنة عُمان' },
  KW: { en: 'State of Kuwait', ar: 'دولة الكويت' },
};

const ATTESTATION_BODY: Record<string, { en: string; ar: string }> = {
  TAX_RESIDENCY: {
    en: 'This is to officially certify that the entity named herein is registered as a tax resident in the jurisdiction stated above and has fulfilled its statutory registration and reporting obligations for the applicable fiscal period in accordance with the governing tax legislation and applicable Double Taxation Treaties.',
    ar: 'يُشهد رسمياً بأن الكيان المذكور أدناه مسجل كمقيم ضريبي في الدولة الموضحة أعلاه، وقد استوفى كافة التزاماته النظامية المتعلقة بالتسجيل وتقديم الإقرارات عن الفترة المالية المعنية، وذلك وفقاً للتشريعات الضريبية النافذة واتفاقيات تجنب الازدواج الضريبي المعمول بها.',
  },
  VAT_REGISTRATION: {
    en: 'This is to officially certify that the taxable person named herein is duly registered for Value Added Tax (VAT) under the Tax Registration Number stated below, and is authorized to issue tax invoices and collect VAT in compliance with the GCC Unified VAT Agreement and local implementing regulations.',
    ar: 'يُشهد رسمياً بأن الشخص الخاضع للضريبة المذكور أدناه مسجل أصولاً لأغراض ضريبة القيمة المضافة بموجب الرقم الضريبي الموضح أدناه، ومصرح له بإصدار الفواتير الضريبية وتحصيل الضريبة وفقاً للاتفاقية الموحدة لضريبة القيمة المضافة لدول مجلس التعاون واللوائح التنفيذية المحلية.',
  },
  TAX_COMPLIANCE: {
    en: 'This is to officially certify that the entity named herein has satisfied its tax return filing and payment obligations up to the issue date of this certificate, with no outstanding undisputed tax arrears or pending enforcement notices recorded on the statutory ledger.',
    ar: 'يُشهد رسمياً بأن الكيان المذكور أدناه قد استوفى كافة التزاماته المتعلقة بتقديم الإقرارات وسداد الضرائب المستحقة حتى تاريخ إصدار هذه الشهادة، ولا توجد عليه أي متأخرات ضريبية غير متنازع عليها أو إشعارات تنفيذية معلقة في السجل النظامي.',
  },
  GOOD_STANDING: {
    en: 'This is to officially certify that the entity named herein is duly constituted, active, and in good regulatory standing under the applicable commercial and fiscal laws of the stated jurisdiction, with all mandatory annual declarations up to date.',
    ar: 'يُشهد رسمياً بأن الكيان المذكور أدناه مؤسس أصولاً ونشط ويتمتع بوضع نظامي وتنظيمي سليم بموجب القوانين التجارية والمالية النافذة في الدولة الموضحة، مع استيفاء جميع الإقرارات السنوية الإلزامية.',
  },
  WITHHOLDING_TAX: {
    en: 'This is to officially certify that the entity named herein qualifies for the applicable withholding tax treatment or treaty exemption specified under the governing statutory framework for the stated fiscal period, subject to verification of supporting beneficial ownership records.',
    ar: 'يُشهد رسمياً بأن الكيان المذكور أدناه مؤهل للمعاملة الضريبية أو الإعفاء من ضريبة الاستقطاع المقررة بموجب الإطار التشريعي والاتفاقيات النافذة للفترة المالية الموضحة، مع مراعاة التحقق من مستندات الملكية المستفيدة المؤيدة.',
  },
};

function formatDate(iso: string | null | undefined, lang: 'en' | 'ar'): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-AE' : 'en-GB', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(d);
  } catch {
    return String(iso);
  }
}

function dataUrlToBuffer(dataUrl: string | null): Buffer | null {
  if (!dataUrl) return null;
  const match = dataUrl.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  return Buffer.from(match[2], 'base64');
}

export function generateCertificatePdfBytes(payload: CertificatePdfPayload): Uint8Array {
  const { certificate, language, branding } = payload;
  const isAr = language === 'ar';

  const country = COUNTRY_NAMES[certificate.countryCode] || {
    en: certificate.countryCode,
    ar: certificate.countryCode,
  };
  const title = isAr ? certificate.titleAr : certificate.titleEn;
  const entityName = isAr ? certificate.entityNameAr : certificate.entityNameEn;
  const authorityName = isAr ? certificate.authorityNameAr : certificate.authorityNameEn;
  const countryName = isAr ? country.ar : country.en;
  const bodyCopy = (ATTESTATION_BODY[certificate.certificateType] || ATTESTATION_BODY.TAX_COMPLIANCE)[language];

  const signatoryName = isAr
    ? branding.signatory.nameAr || 'المفوض بالتوقيع'
    : branding.signatory.nameEn || 'Authorized Signatory';
  const signatoryTitle = isAr
    ? branding.signatory.titleAr || 'الإدارة المالية والضريبية'
    : branding.signatory.titleEn || 'Finance & Tax Compliance Office';

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const regularB64 = loadFontBase64('NotoNaskhArabic-Regular.ttf');
  const boldB64 = loadFontBase64('NotoNaskhArabic-Bold.ttf');
  doc.addFileToVFS('/fonts/NotoNaskhArabic-Regular.ttf', regularB64);
  doc.addFileToVFS('/fonts/NotoNaskhArabic-Bold.ttf', boldB64);
  doc.addFont('/fonts/NotoNaskhArabic-Regular.ttf', 'NotoNaskhArabic', 'normal');
  doc.addFont('/fonts/NotoNaskhArabic-Bold.ttf', 'NotoNaskhArabic', 'bold');

  const PAGE_W = 210;
  const MARGIN = 12;
  const INNER_W = PAGE_W - 2 * MARGIN;
  let y = 10;

  const setFont = (size: number, weight: 'normal' | 'bold' = 'normal') => {
    doc.setFont(isAr ? 'NotoNaskhArabic' : 'helvetica', weight);
    doc.setFontSize(size);
  };

  const isArabicText = (text: string): boolean => /[\u0600-\u06FF]/.test(text);
  const shaped = (text: string): string => (isAr && isArabicText(text) ? shapeArabic(text) : text);

  const write = (text: string, x: number, yPos: number, options: { align?: 'left' | 'right' | 'center'; size?: number; weight?: 'normal' | 'bold'; color?: string } = {}) => {
    if (options.size) doc.setFontSize(options.size);
    doc.setFont(isAr ? 'NotoNaskhArabic' : 'helvetica', options.weight ?? 'normal');
    if (options.color) doc.setTextColor(options.color);
    const alignedX = options.align === 'right' ? PAGE_W - MARGIN : options.align === 'center' ? PAGE_W / 2 : MARGIN;
    doc.text(shaped(text), alignedX, yPos, { align: options.align });
    doc.setTextColor('#122338');
    if (options.size) doc.setFontSize(12);
  };

  // ---- Header block ----
  setFont(20, 'bold');
  doc.setTextColor('#122338');
  doc.text(shaped(isAr ? 'شهادة رسمية معتمدة' : 'OFFICIAL ATTESTED CERTIFICATE'), PAGE_W / 2, y, { align: 'center' });
  y += 8;

  setFont(10, 'bold');
  doc.text(shaped(countryName), PAGE_W / 2, y, { align: 'center' });
  y += 6;

  setFont(11, 'bold');
  doc.text(shaped(authorityName), PAGE_W / 2, y, { align: 'center' });
  y += 10;

  // Title block
  setFont(24, 'bold');
  doc.text(shaped(title), PAGE_W / 2, y, { align: 'center' });
  y += 6;

  setFont(11, 'normal');
  doc.setTextColor('#6E5118');
  doc.text(`${isAr ? 'رقم الشهادة' : 'Certificate No.'}: ${certificate.certificateNumber}`, PAGE_W / 2, y, { align: 'center' });
  doc.setTextColor('#122338');
  y += 12;

  // Attestation body
  setFont(12, 'normal');
  const bodyLines = doc.splitTextToSize(shaped(bodyCopy), INNER_W);
  doc.text(bodyLines, isAr ? PAGE_W - MARGIN : MARGIN, y, { align: isAr ? 'right' : 'left' });
  y += bodyLines.length * 6.5 + 10;

  // Details table
  const rows: [string, string][] = [
    [isAr ? 'اسم الكيان القانوني' : 'Legal Entity Name', entityName],
    [isAr ? 'الرقم الضريبي (TRN)' : 'Tax Registration No. (TRN)', certificate.taxRegistrationNumber || '—'],
    [isAr ? 'الولاية القضائية' : 'Jurisdiction', `${countryName} (${certificate.countryCode})`],
    [isAr ? 'الجهة المصدرة' : 'Issuing Authority', authorityName],
    [isAr ? 'الفترة المالية' : 'Fiscal Period', certificate.fiscalPeriod || '—'],
    [isAr ? 'تاريخ الإصدار' : 'Issue Date', formatDate(certificate.issueDate, language)],
    [isAr ? 'تاريخ الانتهاء' : 'Expiry Date', formatDate(certificate.expiryDate, language)],
    [isAr ? 'الحالة' : 'Status', certificate.status],
    [isAr ? 'رمز التحقق الرقمي' : 'Verification Hash', certificate.verificationHash || '—'],
  ];

  const rowH = 6.5;
  const labelW = 62;
  const tableTop = y;
  doc.setDrawColor('#D8CEB8');
  doc.setFillColor('#F4F1EA');
  doc.rect(MARGIN, tableTop, INNER_W, rowH * rows.length, 'F');
  setFont(11, 'bold');
  doc.setTextColor('#505F76');
  rows.forEach(([label, value], i) => {
    const ry = tableTop + i * rowH + rowH / 2 + 2;
    doc.text(shaped(label), MARGIN + 4, ry);
    const valX = isAr ? MARGIN + labelW - 2 : MARGIN + labelW + 4;
    setFont(11, 'normal');
    doc.setTextColor('#122338');
    doc.text(shaped(value), valX, ry, { align: isAr ? 'right' : 'left' });
    if (i < rows.length - 1) {
      doc.setDrawColor('#E5E2DA');
      doc.line(MARGIN, tableTop + (i + 1) * rowH, MARGIN + INNER_W, tableTop + (i + 1) * rowH);
    }
  });
  y = tableTop + rows.length * rowH + 14;

  // Attestation footer: seal + signature side by side
  const sealBuf = dataUrlToBuffer(branding.sealDataUrl);
  const sigBuf = dataUrlToBuffer(branding.signatureDataUrl);
  const halfW = INNER_W / 2 - 6;

  const sealX = MARGIN;
  const sigX = MARGIN + halfW + 12;

  setFont(10, 'bold');
  doc.text(shaped(isAr ? 'الختم الرسمي للشركة' : 'Official Company Seal'), sealX, y);
  const sealImgY = y + 5;
  const sealSlotH = 26;
  if (sealBuf) {
    doc.addImage(sealBuf, 'PNG', sealX, sealImgY, 30, 20);
  }
  doc.rect(sealX, sealImgY, 30, sealSlotH);
  setFont(8, 'normal');
  doc.setTextColor('#64748B');
  doc.text(shaped(isAr ? 'الختم غير مرفوع' : 'No seal uploaded'), sealX + 15, sealImgY + sealSlotH - 4, { align: 'center' });

  setFont(10, 'bold');
  doc.text(shaped(isAr ? 'التوقيع المعتمد' : 'Authorized Signature'), sigX, y);
  const sigImgY = y + 5;
  if (sigBuf) {
    doc.addImage(sigBuf, 'PNG', sigX, sigImgY, 40, 16);
  }
  doc.rect(sigX, sigImgY, 40, 18);
  setFont(8, 'normal');
  doc.text(shaped(isAr ? 'التوقيع غير مرفوع' : 'No signature uploaded'), sigX + 20, sigImgY + 16, { align: 'center' });
  setFont(9, 'normal');
  doc.setTextColor('#122338');
  doc.text(shaped(signatoryName), sigX + 20, sigImgY + 20, { align: 'center' });
  setFont(8, 'normal');
  doc.text(shaped(signatoryTitle), sigX + 20, sigImgY + 24, { align: 'center' });

  y = sigImgY + 30;

  // Legal strip
  setFont(8, 'normal');
  doc.setTextColor('#64748B');
  const footerNote = isAr
    ? 'تم إصدار هذه الشهادة إلكترونياً وهي مصدقة بالختم الرسمي والتوقيع المعتمد. يمكن التحقق من صحتها عبر رمز التحقق الرقمي الموضح أعلاه.'
    : 'This official certificate is electronically generated and attested with the registered company seal and authorized signature. Authenticity may be verified using the digital verification hash above.';
  doc.text(shaped(footerNote), PAGE_W / 2, y, { align: 'center' });
  y += 6;
  doc.text(
    `${isAr ? 'تاريخ الإنشاء' : 'Generated on'}: ${formatDate(payload.generatedAt, language)}   ·   ${certificate.certificateNumber} · ${language.toUpperCase()}`,
    PAGE_W / 2,
    y,
    { align: 'center' },
  );

  const out = doc.output('arraybuffer');
  return new Uint8Array(out);
}
