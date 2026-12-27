import { CertificateGenerationPayload, CertificateType } from './types';

const COUNTRY_NAMES: Record<string, { en: string; ar: string }> = {
  AE: { en: 'United Arab Emirates', ar: 'الإمارات العربية المتحدة' },
  SA: { en: 'Kingdom of Saudi Arabia', ar: 'المملكة العربية السعودية' },
  QA: { en: 'State of Qatar', ar: 'دولة قطر' },
  BH: { en: 'Kingdom of Bahrain', ar: 'مملكة البحرين' },
  OM: { en: 'Sultanate of Oman', ar: 'سلطنة عُمان' },
  KW: { en: 'State of Kuwait', ar: 'دولة الكويت' },
};

const ATTESTATION_BODY: Record<CertificateType, { en: string; ar: string }> = {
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

function escapeHtml(value: string | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeImageDataUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value);
}

function formatDisplayDate(iso: string | null | undefined, lang: 'en' | 'ar'): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return escapeHtml(iso);
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-AE' : 'en-GB', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(d);
  } catch {
    return escapeHtml(iso);
  }
}

export function buildOfficialCertificateHtml(payload: CertificateGenerationPayload): string {
  const { certificate: cert, language, generatedAt, branding } = payload;
  const isAr = language === 'ar';
  const dir = isAr ? 'rtl' : 'ltr';
  const langAttr = isAr ? 'ar' : 'en';

  const country = COUNTRY_NAMES[cert.countryCode] || { en: cert.countryCode, ar: cert.countryCode };
  const title = isAr ? cert.titleAr : cert.titleEn;
  const entityName = isAr ? cert.entityNameAr : cert.entityNameEn;
  const authorityName = isAr ? cert.authorityNameAr : cert.authorityNameEn;
  const countryName = isAr ? country.ar : country.en;
  const bodyCopy = (ATTESTATION_BODY[cert.certificateType] || ATTESTATION_BODY.TAX_COMPLIANCE)[language];
  const signatoryName = isAr
    ? branding.signatory.nameAr || 'المفوض بالتوقيع'
    : branding.signatory.nameEn || 'Authorized Signatory';
  const signatoryTitle = isAr
    ? branding.signatory.titleAr || 'الإدارة المالية والضريبية'
    : branding.signatory.titleEn || 'Finance & Tax Compliance Office';

  const safeSeal = isSafeImageDataUrl(branding.sealDataUrl) ? branding.sealDataUrl : null;
  const safeSig = isSafeImageDataUrl(branding.signatureDataUrl) ? branding.signatureDataUrl : null;

  const fontImport = isAr
    ? 'https://fonts.googleapis.com/css2?family=Noto+Naskh+Arabic:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap'
    : 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Cinzel:wght@600;700&family=JetBrains+Mono:wght@400;500;600&display=swap';

  const primaryFont = isAr
    ? "'Noto Naskh Arabic', serif"
    : "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  const headingFont = isAr
    ? "'Noto Naskh Arabic', serif"
    : "'Cinzel', Georgia, 'Times New Roman', serif";

  const labels = isAr
    ? {
        officialDoc: 'شهادة رسمية معتمدة',
        certificateNo: 'رقم الشهادة',
        jurisdiction: 'الولاية القضائية',
        issuingAuthority: 'الجهة المصدرة',
        entityName: 'اسم الكيان القانوني',
        trn: 'الرقم الضريبي (TRN)',
        fiscalPeriod: 'الفترة المالية',
        issueDate: 'تاريخ الإصدار',
        expiryDate: 'تاريخ الانتهاء',
        status: 'الحالة',
        verificationCode: 'رمز التحقق الرقمي',
        sealHeading: 'الختم الرسمي للشركة',
        sigHeading: 'التوقيع المعتمد',
        sealMissing: 'لم يتم رفع ختم الشركة',
        sigMissing: 'لم يتم رفع التوقيع المعتمد',
        footerNote:
          'تم إصدار هذه الشهادة إلكترونياً وهي مصدقة بالختم الرسمي والتوقيع المعتمد. يمكن التحقق من صحتها عبر رمز التحقق الرقمي الموضح أعلاه.',
        generatedOn: 'تاريخ الإنشاء',
        activeStatus: cert.status === 'ACTIVE' ? 'سارية ومعتمدة' : cert.status === 'ISSUED' ? 'صادرة' : cert.status,
      }
    : {
        officialDoc: 'OFFICIAL ATTESTED CERTIFICATE',
        certificateNo: 'Certificate No.',
        jurisdiction: 'Jurisdiction',
        issuingAuthority: 'Issuing Authority',
        entityName: 'Legal Entity Name',
        trn: 'Tax Registration No. (TRN)',
        fiscalPeriod: 'Fiscal Period',
        issueDate: 'Issue Date',
        expiryDate: 'Expiry Date',
        status: 'Status',
        verificationCode: 'Verification Hash',
        sealHeading: 'Official Company Seal',
        sigHeading: 'Authorized Signature',
        sealMissing: 'Company seal not uploaded',
        sigMissing: 'Authorized signature not uploaded',
        footerNote:
          'This official certificate is electronically generated and attested with the registered company seal and authorized signature. Authenticity may be verified using the digital verification hash above.',
        generatedOn: 'Generated on',
        activeStatus: cert.status,
      };

  return `<!DOCTYPE html>
<html lang="${langAttr}" dir="${dir}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)} — ${escapeHtml(cert.certificateNumber)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="${fontImport}" rel="stylesheet" />
  <style>
    @page {
      size: A4 portrait;
      margin: 0;
    }
    * {
      box-sizing: border-box;
    }
    body {
      margin: 0;
      padding: 24px;
      background: #ECEAE3;
      color: #122338;
      font-family: ${primaryFont};
      direction: ${dir};
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      width: 210mm;
      min-height: 297mm;
      margin: 0 auto;
      background: #FFFEFA;
      padding: 12mm;
      box-shadow: 0 12px 36px rgba(18, 35, 56, 0.16);
      position: relative;
      display: flex;
      flex-direction: column;
    }
    .outer-frame {
      flex: 1;
      border: 3px solid #122338;
      padding: 5px;
      position: relative;
      display: flex;
      flex-direction: column;
    }
    .inner-frame {
      flex: 1;
      border: 1.5px solid #8E6B23;
      padding: 26px 32px 24px;
      position: relative;
      display: flex;
      flex-direction: column;
      background:
        radial-gradient(circle at 50% 45%, rgba(142, 107, 35, 0.045) 0%, rgba(255, 254, 250, 0) 62%),
        linear-gradient(180deg, rgba(18, 35, 56, 0.015) 0%, rgba(255, 254, 250, 0) 18%);
    }
    .corner {
      position: absolute;
      width: 20px;
      height: 20px;
      border-color: #8E6B23;
      border-style: solid;
    }
    .corner-tl { top: 6px; left: 6px; border-width: 2.5px 0 0 2.5px; }
    .corner-tr { top: 6px; right: 6px; border-width: 2.5px 2.5px 0 0; }
    .corner-bl { bottom: 6px; left: 6px; border-width: 0 0 2.5px 2.5px; }
    .corner-br { bottom: 6px; right: 6px; border-width: 0 2.5px 2.5px 0; }
    .watermark {
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 310px;
      height: 310px;
      opacity: 0.045;
      pointer-events: none;
    }
    .header {
      text-align: center;
      border-bottom: 1.5px solid #D8CEB8;
      padding-bottom: 18px;
      margin-bottom: 22px;
      position: relative;
      z-index: 1;
    }
    .emblem {
      width: 66px;
      height: 66px;
      margin: 0 auto 10px;
      display: block;
    }
    .badge {
      display: inline-block;
      padding: 4px 16px;
      border: 1px solid #8E6B23;
      background: #F7F1E3;
      color: #6E5118;
      font-size: ${isAr ? '12.5px' : '10.5px'};
      font-weight: 700;
      letter-spacing: ${isAr ? '0' : '0.16em'};
      border-radius: 2px;
      margin-bottom: 10px;
    }
    .country-line {
      font-size: ${isAr ? '16px' : '13px'};
      font-weight: 600;
      color: #505F76;
      margin: 2px 0;
    }
    .authority-line {
      font-size: ${isAr ? '18px' : '14px'};
      font-weight: 700;
      color: #122338;
      margin: 2px 0 0;
    }
    .title-block {
      text-align: center;
      margin: 12px 0 22px;
      position: relative;
      z-index: 1;
    }
    .cert-title {
      font-family: ${headingFont};
      font-size: ${isAr ? '28px' : '24px'};
      font-weight: 700;
      color: #122338;
      margin: 0 0 8px;
      line-height: 1.35;
    }
    .cert-number {
      font-family: 'JetBrains Mono', monospace;
      font-size: 13px;
      color: #6E5118;
      background: #F7F1E3;
      display: inline-block;
      padding: 4px 14px;
      border-radius: 4px;
      border: 1px solid #E2D4B7;
      direction: ltr;
    }
    .attestation-body {
      font-size: ${isAr ? '16px' : '13.5px'};
      line-height: ${isAr ? '2.05' : '1.78'};
      color: #26364B;
      text-align: ${isAr ? 'justify' : 'center'};
      max-width: 92%;
      margin: 0 auto 24px;
      position: relative;
      z-index: 1;
    }
    .details-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 28px;
      position: relative;
      z-index: 1;
      border: 1px solid #D8CEB8;
    }
    .details-table tr:nth-child(even) {
      background: #FAF8F3;
    }
    .details-table th,
    .details-table td {
      padding: 10px 14px;
      border-bottom: 1px solid #E5E2DA;
      font-size: ${isAr ? '14.5px' : '12.5px'};
      vertical-align: middle;
    }
    .details-table th {
      width: 38%;
      text-align: ${isAr ? 'right' : 'left'};
      color: #505F76;
      font-weight: 600;
      background: #F4F1EA;
      border-${isAr ? 'left' : 'right'}: 1px solid #E5E2DA;
    }
    .details-table td {
      text-align: ${isAr ? 'right' : 'left'};
      color: #122338;
      font-weight: 700;
    }
    .mono {
      font-family: 'JetBrains Mono', monospace;
      font-size: 12px;
      direction: ltr;
      display: inline-block;
    }
    .status-pill {
      display: inline-block;
      padding: 2px 10px;
      border-radius: 999px;
      background: #EBF7EE;
      color: #226845;
      border: 1px solid #B7E1C4;
      font-size: ${isAr ? '13px' : '11px'};
      font-weight: 700;
    }
    .attestation-footer {
      margin-top: auto;
      padding-top: 20px;
      border-top: 1.5px solid #D8CEB8;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 28px;
      align-items: end;
      position: relative;
      z-index: 1;
    }
    .attest-box {
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
    }
    .attest-image-slot {
      width: 170px;
      height: 112px;
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
    }
    .attest-image-slot.seal-slot img {
      max-width: 116px;
      max-height: 110px;
      object-fit: contain;
      filter: drop-shadow(0 1px 2px rgba(18, 35, 56, 0.14));
    }
    .attest-image-slot.sig-slot img {
      max-width: 168px;
      max-height: 82px;
      object-fit: contain;
    }
    .placeholder-slot {
      width: 148px;
      height: 86px;
      border: 1.5px dashed #C9C5B9;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #64748B;
      font-size: ${isAr ? '12px' : '10.5px'};
      padding: 8px;
      background: #FAF8F3;
    }
    .sig-line {
      width: 185px;
      border-top: 1.5px solid #122338;
      padding-top: 6px;
    }
    .attest-label {
      font-size: ${isAr ? '13.5px' : '11px'};
      font-weight: 700;
      color: #6E5118;
      text-transform: ${isAr ? 'none' : 'uppercase'};
      letter-spacing: ${isAr ? '0' : '0.06em'};
    }
    .sig-name {
      font-size: ${isAr ? '14.5px' : '12px'};
      font-weight: 700;
      color: #122338;
      margin-top: 2px;
    }
    .sig-title {
      font-size: ${isAr ? '12.5px' : '10.5px'};
      color: #505F76;
    }
    .legal-strip {
      margin-top: 18px;
      padding-top: 10px;
      border-top: 1px solid #E5E2DA;
      text-align: center;
      font-size: ${isAr ? '11.5px' : '10px'};
      color: #64748B;
      line-height: 1.55;
      position: relative;
      z-index: 1;
    }
    .verify-row {
      margin-top: 6px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: ${isAr ? '11px' : '9.5px'};
      color: #505F76;
    }
    @media print {
      body {
        padding: 0;
        background: #FFFFFF;
      }
      .sheet {
        box-shadow: none;
        width: 210mm;
        height: 297mm;
        margin: 0;
      }
    }
  </style>
</head>
<body>
  <article class="sheet">
    <div class="outer-frame">
      <span class="corner corner-tl"></span>
      <span class="corner corner-tr"></span>
      <span class="corner corner-bl"></span>
      <span class="corner corner-br"></span>
      <div class="inner-frame">
        <!-- Subtle Official Geometric Watermark -->
        <svg class="watermark" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <polygon points="100,8 192,100 100,192 8,100" fill="none" stroke="var(--brand-gold)" stroke-width="4" />
          <polygon points="100,28 172,100 100,172 28,100" fill="none" stroke="var(--brand-primary)" stroke-width="3" />
          <circle cx="100" cy="100" r="44" fill="none" stroke="var(--brand-gold)" stroke-width="2.5" />
          <circle cx="100" cy="100" r="22" fill="var(--brand-gold)" opacity="0.25" />
        </svg>

        <header class="header">
          <!-- Official Emblem -->
          <svg class="emblem" viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <circle cx="40" cy="40" r="37" fill="var(--brand-gold-soft)" stroke="var(--brand-gold)" stroke-width="2" />
            <polygon points="40,9 71,40 40,71 9,40" fill="none" stroke="var(--brand-primary)" stroke-width="2" />
            <polygon points="40,18 62,40 40,62 18,40" fill="none" stroke="var(--brand-gold)" stroke-width="1.5" />
            <circle cx="40" cy="40" r="10" fill="var(--brand-primary)" />
            <polygon points="40,32 48,40 40,48 32,40" fill="var(--brand-gold-text)" />
          </svg>
          <div class="badge">${escapeHtml(labels.officialDoc)}</div>
          <div class="country-line">${escapeHtml(countryName)}</div>
          <div class="authority-line">${escapeHtml(authorityName)}</div>
        </header>

        <section class="title-block">
          <h1 class="cert-title">${escapeHtml(title)}</h1>
          <div class="cert-number">${escapeHtml(labels.certificateNo)}: ${escapeHtml(cert.certificateNumber)}</div>
        </section>

        <p class="attestation-body">${escapeHtml(bodyCopy)}</p>

        <table class="details-table">
          <tbody>
            <tr>
              <th>${escapeHtml(labels.entityName)}</th>
              <td>${escapeHtml(entityName)}</td>
            </tr>
            <tr>
              <th>${escapeHtml(labels.trn)}</th>
              <td><span class="mono">${escapeHtml(cert.taxRegistrationNumber || '—')}</span></td>
            </tr>
            <tr>
              <th>${escapeHtml(labels.jurisdiction)}</th>
              <td>${escapeHtml(countryName)} (${escapeHtml(cert.countryCode)})</td>
            </tr>
            <tr>
              <th>${escapeHtml(labels.issuingAuthority)}</th>
              <td>${escapeHtml(authorityName)}</td>
            </tr>
            <tr>
              <th>${escapeHtml(labels.fiscalPeriod)}</th>
              <td>${escapeHtml(cert.fiscalPeriod || '—')}</td>
            </tr>
            <tr>
              <th>${escapeHtml(labels.issueDate)}</th>
              <td>${formatDisplayDate(cert.issueDate, language)}</td>
            </tr>
            <tr>
              <th>${escapeHtml(labels.expiryDate)}</th>
              <td>${formatDisplayDate(cert.expiryDate, language)}</td>
            </tr>
            <tr>
              <th>${escapeHtml(labels.status)}</th>
              <td><span class="status-pill">${escapeHtml(labels.activeStatus)}</span></td>
            </tr>
            <tr>
              <th>${escapeHtml(labels.verificationCode)}</th>
              <td><span class="mono">${escapeHtml(cert.verificationHash || '—')}</span></td>
            </tr>
          </tbody>
        </table>

        <section class="attestation-footer">
          <div class="attest-box">
            <div class="attest-image-slot seal-slot">
              ${
                safeSeal
                  ? `<img src="${safeSeal}" alt="${escapeHtml(labels.sealHeading)}" />`
                  : `<div class="placeholder-slot">${escapeHtml(labels.sealMissing)}</div>`
              }
            </div>
            <div class="sig-line">
              <div class="attest-label">${escapeHtml(labels.sealHeading)}</div>
            </div>
          </div>

          <div class="attest-box">
            <div class="attest-image-slot sig-slot">
              ${
                safeSig
                  ? `<img src="${safeSig}" alt="${escapeHtml(labels.sigHeading)}" />`
                  : `<div class="placeholder-slot">${escapeHtml(labels.sigMissing)}</div>`
              }
            </div>
            <div class="sig-line">
              <div class="attest-label">${escapeHtml(labels.sigHeading)}</div>
              <div class="sig-name">${escapeHtml(signatoryName)}</div>
              <div class="sig-title">${escapeHtml(signatoryTitle)}</div>
            </div>
          </div>
        </section>

        <footer class="legal-strip">
          <div>${escapeHtml(labels.footerNote)}</div>
          <div class="verify-row">
            <span>${escapeHtml(labels.generatedOn)}: ${formatDisplayDate(generatedAt, language)}</span>
            <span class="mono">${escapeHtml(cert.certificateNumber)} · ${language.toUpperCase()}</span>
          </div>
        </footer>
      </div>
    </div>
  </article>
</body>
</html>`;
}

export function downloadCertificateHtml(payload: CertificateGenerationPayload): void {
  const html = buildOfficialCertificateHtml(payload);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const safeNum = payload.certificate.certificateNumber.replace(/[^a-zA-Z0-9_-]/g, '_');
  const link = document.createElement('a');
  link.href = url;
  link.download = `Certificate_${safeNum}_${payload.language.toUpperCase()}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function printCertificateAsPdf(payload: CertificateGenerationPayload): boolean {
  const html = buildOfficialCertificateHtml(payload);
  const win = window.open('', '_blank', 'width=900,height=1080');
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.onload = () => {
    setTimeout(() => {
      win.focus();
      win.print();
    }, 350);
  };
  return true;
}
