import { SimulatedTransaction, TaxPrecheckResult, GCCCountry } from '../types/architecture';

/**
 * Deterministic Tax Calculation Service (Architecture Reference Implementation)
 * Demonstrates strict non-LLM mathematical execution across GCC jurisdictions.
 */
export function executeDeterministicTaxPrecheck(tx: SimulatedTransaction): TaxPrecheckResult {
  const amount = tx.amount;
  let vatRate = 0;
  let vatAmount = 0;
  let vatRuleId = 'NONE';
  let whtRate = 0;
  let whtAmount = 0;
  let whtRuleId = 'NONE';
  let citImpact = 'Standard Corporate Tax Assessment Applicable';
  const riskFlags: string[] = [];
  let peRiskDetected = false;
  const requiredEvidence: string[] = ['Commercial Invoice (Tax Compliant)', 'Vendor Master Contract'];
  let governingLawCitation = '';

  const isCrossBorder = tx.counterpartyJurisdiction !== tx.jurisdiction;

  switch (tx.jurisdiction) {
    case 'QA': {
      // Qatar Law No. 24 of 2018 (Income Tax Law)
      vatRate = 0;
      vatAmount = 0;
      vatRuleId = 'QA-VAT-PENDING-v2026';
      governingLawCitation = 'Qatar State Law No. 24 of 2018 & Executive Regulations (Art. 33)';

      if (isCrossBorder && (tx.category === 'SERVICES' || tx.category === 'MANAGEMENT_FEES')) {
        whtRate = 5.0;
        whtAmount = (amount * whtRate) / 100;
        whtRuleId = 'QA-GTA-WHT-SERV-01-v2026.1';
        requiredEvidence.push('Withholding Tax Form WHT-01', 'Tax Residence Certificate (TRC) of Vendor');
        riskFlags.push('Mandatory 5% WHT remittance to GTA within 16 days of following month');
      } else if (isCrossBorder && tx.category === 'ROYALTIES') {
        whtRate = 5.0;
        whtAmount = (amount * whtRate) / 100;
        whtRuleId = 'QA-GTA-WHT-ROYL-01-v2026.1';
        requiredEvidence.push('IP Licensing Agreement', 'TRC for Double Tax Treaty evaluation');
      }

      if (amount > 200000 && isCrossBorder) {
        peRiskDetected = true;
        riskFlags.push('Service duration & presence threshold check required for Service PE under Qatar-DTT');
      }
      citImpact = 'Expense is deductible for Qatar CIT (10%) subject to proof of WHT remittance.';
      break;
    }

    case 'AE': {
      // UAE Federal Decree-Law No. 47 of 2022 & Decree-Law No. 8 of 2017 (VAT)
      governingLawCitation = 'UAE Federal Decree-Law No. 47 of 2022 (CIT) & Decree-Law No. 8 of 2017 (VAT)';
      
      // VAT 5%
      if (tx.category !== 'DIVIDENDS') {
        vatRate = 5.0;
        vatAmount = (amount * vatRate) / 100;
        vatRuleId = isCrossBorder ? 'AE-FTA-VAT-RCM-01-v2026.2' : 'AE-FTA-VAT-STD-01-v2026.2';
        if (isCrossBorder) {
          requiredEvidence.push('Reverse Charge Mechanism (RCM) Accounting Entry');
        }
      }

      // WHT currently 0%
      whtRate = 0;
      whtAmount = 0;
      whtRuleId = 'AE-FTA-WHT-ZERO-v2026.2';

      if (tx.category === 'MANAGEMENT_FEES' || tx.category === 'ROYALTIES') {
        riskFlags.push('Arm’s Length Principle & Transfer Pricing Local File documentation required (Art. 34)');
        requiredEvidence.push('Transfer Pricing Benchmarking Report');
      }

      if (isCrossBorder && amount > 500000) {
        peRiskDetected = true;
        riskFlags.push('Dependent Agent / Fixed Place PE analysis required under UAE CIT Art. 14');
      }

      citImpact = 'Subject to UAE 9% Corporate Tax on taxable profits above AED 375,000 threshold.';
      break;
    }

    case 'SA': {
      // Saudi Arabia ZATCA: Royal Decree M/1 & VAT Regulations
      governingLawCitation = 'KSA Income Tax Law (Royal Decree M/1) & ZATCA Unified VAT Implementing Regulations';
      
      // VAT 15%
      if (tx.category !== 'DIVIDENDS') {
        vatRate = 15.0;
        vatAmount = (amount * vatRate) / 100;
        vatRuleId = isCrossBorder ? 'SA-ZATCA-VAT-IMPORT-v2026.1' : 'SA-ZATCA-VAT-STD15-v2026.1';
        requiredEvidence.push('ZATCA FATOORA Phase 2 Compliant E-Invoice XML / QR Code');
      }

      // WHT Matrix
      if (isCrossBorder) {
        if (tx.category === 'SERVICES' || tx.category === 'MANAGEMENT_FEES') {
          whtRate = tx.category === 'MANAGEMENT_FEES' ? 20.0 : 5.0; // Management 20%, technical 5%
          whtAmount = (amount * whtRate) / 100;
          whtRuleId = `SA-ZATCA-WHT-${tx.category === 'MANAGEMENT_FEES' ? 'MGMT20' : 'TECH05'}-v2026.1`;
          requiredEvidence.push('ZATCA WHT Monthly Return Form', 'Foreign Vendor Tax Residence Certificate');
          riskFlags.push(`KSA Withholding Tax (${whtRate}%) must be settled via ERAD portal within 10 days`);
        } else if (tx.category === 'ROYALTIES') {
          whtRate = 15.0;
          whtAmount = (amount * whtRate) / 100;
          whtRuleId = 'SA-ZATCA-WHT-ROYL15-v2026.1';
          requiredEvidence.push('IP Royalty Contract', 'ZATCA DTT Relief Claim Form (if treaty applies)');
        }
      }

      if (isCrossBorder && amount > 100000) {
        peRiskDetected = true;
        riskFlags.push('Service PE risk: Presence in KSA exceeding 183 days in a 12-month period');
      }

      citImpact = 'Corporate Tax 20% on non-Saudi equity share / Zakat 2.5778% on Saudi equity share.';
      break;
    }

    case 'BH': {
      governingLawCitation = 'Bahrain Decree-Law No. 48 of 2018 (VAT Law) & NBR VAT Executive Regulations';
      vatRate = 10.0;
      vatAmount = (amount * vatRate) / 100;
      vatRuleId = 'BH-NBR-VAT-STD10-v2026.1';
      whtRate = 0;
      whtAmount = 0;
      whtRuleId = 'BH-NBR-WHT-ZERO-v2026.1';
      citImpact = 'General business CIT 0% (Hydrocarbons 46%). Economic Substance Filing required.';
      requiredEvidence.push('NBR Tax Invoice with Registered TRN', 'Proof of Customs Import Entry');
      break;
    }

    case 'OM': {
      governingLawCitation = 'Oman Royal Decree No. 28/2009 (Income Tax) & Royal Decree No. 121/2020 (VAT)';
      vatRate = 5.0;
      vatAmount = (amount * vatRate) / 100;
      vatRuleId = 'OM-OTA-VAT-STD5-v2026.1';
      
      if (isCrossBorder && (tx.category === 'SERVICES' || tx.category === 'ROYALTIES' || tx.category === 'MANAGEMENT_FEES')) {
        whtRate = 10.0;
        whtAmount = (amount * whtRate) / 100;
        whtRuleId = 'OM-OTA-WHT-SERV10-v2026.1';
        riskFlags.push('Oman 10% Withholding Tax on foreign payments must be deducted at source.');
        requiredEvidence.push('OTA WHT Return Form', 'Vendor DTT Certificate');
      }
      citImpact = 'Oman Corporate Income Tax rate: 15% on net taxable profits.';
      break;
    }

    case 'KW': {
      governingLawCitation = 'Kuwait Amiri Decree No. 3 of 1955 as amended & MoF Tax Circulars';
      vatRate = 0;
      vatAmount = 0;
      vatRuleId = 'KW-VAT-PENDING-v2026';
      
      // Kuwait 5% Mandatory Contract Retention
      whtRate = 5.0;
      whtAmount = (amount * whtRate) / 100;
      whtRuleId = 'KW-MOF-RETENTION-5PCT-v2026.1';
      riskFlags.push('Mandatory 5% contract payment retention required until MoF Tax Clearance Certificate is produced.');
      requiredEvidence.push('MoF Tax Clearance Certificate Request', 'Signed Commercial Contract with MoF registration');
      citImpact = 'Foreign corporate shareholding subject to 15% CIT. Local entities subject to 2.5% NLST & 1% Zakat.';
      break;
    }
  }

  let riskScore: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' = 'LOW';
  if (peRiskDetected && whtAmount > 0) {
    riskScore = 'CRITICAL';
  } else if (whtAmount > 0 || peRiskDetected) {
    riskScore = 'HIGH';
  } else if (riskFlags.length > 0) {
    riskScore = 'MEDIUM';
  }

  return {
    vatAmount,
    vatRate,
    vatRuleId,
    whtAmount,
    whtRate,
    whtRuleId,
    citImpact,
    riskScore,
    riskFlags,
    peRiskDetected,
    requiredEvidence,
    governingLawCitation,
    calculatedAt: new Date().toISOString(),
  };
}

export function generateEvidenceHash(content: string): string {
  // Simple deterministic hash representation for architecture demo
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  const hex = Math.abs(hash).toString(16).padStart(8, '0');
  return `sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852${hex.slice(0, 8)}`;
}
