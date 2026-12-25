import {
  TaxRiskItem,
  RiskCategory,
  RiskSeverity,
  RiskLikelihood,
  RiskEvaluationContext,
  RiskEvaluationSummary,
  RiskEvidenceItem,
} from '../types';

export class ExplainableRiskEngine {
  private static instance: ExplainableRiskEngine;

  public static getInstance(): ExplainableRiskEngine {
    if (!ExplainableRiskEngine.instance) {
      ExplainableRiskEngine.instance = new ExplainableRiskEngine();
    }
    return ExplainableRiskEngine.instance;
  }

  /**
   * Deterministic Explainable Risk Scanner
   * Evaluates across all 10 statutory risk categories with explicit triggers and traceable evidence.
   */
  public evaluateRisks(ctx: RiskEvaluationContext): RiskEvaluationSummary {
    const evaluationId = `rsk-eval-${Date.now()}`;
    const risks: TaxRiskItem[] = [];
    const now = new Date().toISOString();
    const currency = ctx.transaction?.currency || 'USD';

    // ==========================================
    // 1. CORPORATE TAX (CIT) RISKS
    // ==========================================
    if (ctx.transaction && ctx.transaction.totalAmount > 375000 && ctx.jurisdiction === 'AE') {
      const hasQfzp = ctx.documents?.some((d) => d.type === 'QFZP_CERTIFICATE' && d.verified);
      if (!hasQfzp) {
        risks.push(
          this.buildRiskItem({
            tenantId: ctx.tenantId,
            entityId: ctx.entityId,
            jurisdiction: ctx.jurisdiction,
            category: 'CORPORATE_TAX',
            title: 'UAE Corporate Tax 9% Threshold Crossed Without QFZP Substantiation',
            description: `Transaction amount (${ctx.transaction.totalAmount.toLocaleString()} ${currency}) exceeds statutory AED 375,000 threshold without qualifying free zone documentation.`,
            trigger: `Total gross revenue exceeds statutory AED 375,000 threshold under Federal Decree-Law No. 47/2022 Art. 3.`,
            evidence: [
              {
                id: 'ev-cit-01',
                type: 'TRANSACTION_RECORD',
                description: `Transaction ID: ${ctx.transaction.id}, Reference: ${ctx.transaction.reference}, Amount: ${ctx.transaction.totalAmount} ${currency}`,
                legalCitation: 'UAE Federal Decree-Law No. 47 of 2022, Article 3 & Cabinet Decision No. 55/2023',
              },
            ],
            impact: 'HIGH',
            financialExposureAmount: Number(((ctx.transaction.totalAmount - 375000) * 0.09).toFixed(2)),
            currency,
            likelihood: 'HIGH',
            dueDate: this.calculateDueDate(30),
            resolution: 'Prepare corporate tax provision and substantiate qualifying vs non-qualifying income partitions.',
            source: 'TAX_ENGINE',
            tags: ['CIT', 'UAE', 'Threshold', 'Corporate Tax'],
          })
        );
      }
    }

    // ==========================================
    // 2. VAT RISKS
    // ==========================================
    if (ctx.transaction?.isCrossBorder && ctx.transaction.transactionType === 'services') {
      const rcmRecorded = ctx.documents?.some((d) => d.type === 'REVERSE_CHARGE_DECLARATION' && d.verified);
      if (!rcmRecorded) {
        const vatExposure = Number((ctx.transaction.totalAmount * 0.05).toFixed(2));
        risks.push(
          this.buildRiskItem({
            tenantId: ctx.tenantId,
            entityId: ctx.entityId,
            jurisdiction: ctx.jurisdiction,
            category: 'VAT',
            title: 'Reverse Charge Mechanism (RCM) Omission on Imported Cross-Border Services',
            description: `Imported services from ${ctx.transaction.vendorName || 'overseas vendor'} require mandatory 5% reverse charge self-accounting in Box 3 of VAT return.`,
            trigger: `Cross-border B2B service import detected without attached Reverse Charge Declaration.`,
            evidence: [
              {
                id: 'ev-vat-01',
                type: 'CROSS_BORDER_INVOICE',
                description: `Supplier is foreign; service category is technical/operational consulting.`,
                legalCitation: 'UAE VAT Law Art. 48 / Saudi VAT Implementing Regs Art. 41',
              },
            ],
            impact: 'MEDIUM',
            financialExposureAmount: vatExposure,
            currency,
            likelihood: 'HIGH',
            dueDate: this.calculateDueDate(15),
            resolution: 'Record self-assessed Reverse Charge VAT in General Ledger and include in next periodic VAT return.',
            source: 'TRANSACTION_SCREENING',
            tags: ['VAT', 'RCM', 'Reverse Charge', 'Cross-Border'],
          })
        );
      }
    }

    // ==========================================
    // 3. WITHHOLDING TAX (WHT) RISKS
    // ==========================================
    if (ctx.transaction?.isCrossBorder) {
      const hasWhtLine = ctx.transaction.lineItems?.some(
        (l) => l.category === 'MANAGEMENT_FEES' || l.category === 'TECHNICAL_SERVICES' || l.category === 'ROYALTIES_IP'
      );
      if (hasWhtLine && !ctx.transaction.hasValidTRC) {
        const rate = ctx.jurisdiction === 'SA' ? 0.20 : 0.05;
        const whtExposure = Number((ctx.transaction.totalAmount * rate).toFixed(2));
        risks.push(
          this.buildRiskItem({
            tenantId: ctx.tenantId,
            entityId: ctx.entityId,
            jurisdiction: ctx.jurisdiction,
            category: 'WHT',
            title: `Statutory ${(rate * 100).toFixed(0)}% Withholding Tax Exposure on Cross-Border Outbound Remittance`,
            description: `Cross-border service payment of ${ctx.transaction.totalAmount.toLocaleString()} ${currency} is subject to statutory withholding tax without a valid Tax Residence Certificate (TRC).`,
            trigger: `Cross-border outbound payment for technical/management services with unverified vendor tax residency.`,
            evidence: [
              {
                id: 'ev-wht-01',
                type: 'VENDOR_MASTER_RECORD',
                description: `Vendor has no active TRC certificate on file for current fiscal year.`,
                legalCitation: ctx.jurisdiction === 'SA' ? 'Saudi Income Tax Law Art. 68' : 'Qatar Income Tax Law Art. 9',
              },
            ],
            impact: ctx.jurisdiction === 'SA' ? 'CRITICAL' : 'HIGH',
            financialExposureAmount: whtExposure,
            currency,
            likelihood: 'CERTAIN',
            dueDate: this.calculateDueDate(10),
            resolution: 'Withhold statutory tax at source prior to payment or obtain certified Tax Residence Certificate and Form DTT from vendor.',
            source: 'TAX_ENGINE',
            tags: ['WHT', 'Withholding', 'Cross-Border', 'TRC'],
          })
        );
      }
    }

    // ==========================================
    // 4. TRANSFER PRICING (TP) RISKS
    // ==========================================
    if (ctx.transaction?.isRelatedParty && ctx.transaction.totalAmount > 100000) {
      const hasTpDoc = ctx.documents?.some((d) => d.type === 'TP_LOCAL_FILE' && d.verified);
      if (!hasTpDoc) {
        const tpExposure = Number((ctx.transaction.totalAmount * 0.15).toFixed(2));
        risks.push(
          this.buildRiskItem({
            tenantId: ctx.tenantId,
            entityId: ctx.entityId,
            jurisdiction: ctx.jurisdiction,
            category: 'TP',
            title: 'Potential TP Review: High-Value Related Party Transaction Lacks Arm\'s Length Local File',
            description: `Intercompany transaction of ${ctx.transaction.totalAmount.toLocaleString()} ${currency} with related entity exceeds transfer pricing audit threshold without an attached benchmark study.`,
            trigger: `Related-party transaction exceeds $100,000 without OECD Transfer Pricing Local File on record.`,
            evidence: [
              {
                id: 'ev-tp-01',
                type: 'RELATED_PARTY_SCHEDULE',
                description: `Intragroup transaction with affiliated entity; benchmark markup margin unverified.`,
                legalCitation: 'OECD Transfer Pricing Guidelines & ZATCA/FTA TP Bylaws (Cabinet Decision No. 44/2020)',
              },
            ],
            impact: 'HIGH',
            financialExposureAmount: tpExposure,
            currency,
            likelihood: 'HIGH',
            dueDate: this.calculateDueDate(45),
            resolution: 'Conduct economic benchmarking analysis, prepare OECD Master/Local File, and execute formal Intercompany Service Agreement (ICSA).',
            source: 'AUDIT_CHECK',
            tags: ['TP', 'Transfer Pricing', 'Arm\'s Length', 'Related Party'],
          })
        );
      }
    }

    // ==========================================
    // 5. PERMANENT ESTABLISHMENT (PE) RISKS
    // ==========================================
    if (ctx.transaction?.isCrossBorder && ctx.transaction.totalAmount > 250000) {
      risks.push(
        this.buildRiskItem({
          tenantId: ctx.tenantId,
          entityId: ctx.entityId,
          jurisdiction: ctx.jurisdiction,
          category: 'PE',
          title: 'Permanent Establishment (PE) Service Threshold Risk',
          description: `High-value on-site service engagement (${ctx.transaction.totalAmount.toLocaleString()} ${currency}) creates potential Service PE exposure if personnel presence exceeds 183 days.`,
          trigger: `Cross-border engagement value > $250,000 indicates significant economic presence in source state.`,
          evidence: [
            {
              id: 'ev-pe-01',
              type: 'SERVICE_ENGAGEMENT_CONTRACT',
              description: `On-the-ground duration and supervisory authority require physical presence log.`,
              legalCitation: 'OECD Model Tax Convention Article 5(3) & Bilateral Tax Treaties',
            },
          ],
          impact: 'MEDIUM',
          financialExposureAmount: Number((ctx.transaction.totalAmount * 0.10).toFixed(2)),
          currency,
          likelihood: 'MEDIUM',
          dueDate: this.calculateDueDate(60),
          resolution: 'Audit foreign personnel travel logs to ensure on-the-ground presence remains below treaty 183-day PE threshold.',
          source: 'AUDIT_CHECK',
          tags: ['PE', 'Permanent Establishment', 'Treaty', '183-Days'],
        })
      );
    }

    // ==========================================
    // 6. CONTRACTS RISKS
    // ==========================================
    if (ctx.contracts && ctx.contracts.length > 0) {
      for (const contract of ctx.contracts) {
        if (!contract.hasTaxClause) {
          risks.push(
            this.buildRiskItem({
              tenantId: ctx.tenantId,
              entityId: ctx.entityId,
              jurisdiction: ctx.jurisdiction,
              category: 'CONTRACTS',
              title: `Commercial Contract Missing Mandatory Tax Gross-Up & Indemnity Clause (${contract.reference})`,
              description: `Contract ${contract.reference} (Value: ${contract.value.toLocaleString()} ${currency}) does not allocate VAT, WHT, and statutory levy liabilities.`,
              trigger: `Contract review detected missing standard GCC tax allocation and gross-up clause.`,
              evidence: [
                {
                  id: `ev-cnt-${contract.id}`,
                  type: 'CONTRACT_TEXT',
                  description: `Contract ID: ${contract.id}, Reference: ${contract.reference}`,
                  legalCitation: 'Standard Commercial Contracting GCC Best Practices',
                },
              ],
              impact: 'MEDIUM',
              financialExposureAmount: Number((contract.value * 0.05).toFixed(2)),
              currency,
              likelihood: 'MEDIUM',
              dueDate: this.calculateDueDate(30),
              resolution: 'Execute addendum inserting standard GCC Tax Gross-Up, VAT reverse charge, and WHT deduction provisions.',
              source: 'AUDIT_CHECK',
              tags: ['Contracts', 'Gross-Up', 'Legal', 'Indemnity'],
            })
          );
        }

        if (ctx.jurisdiction === 'KW' && !contract.hasRetentionClause) {
          risks.push(
            this.buildRiskItem({
              tenantId: ctx.tenantId,
              entityId: ctx.entityId,
              jurisdiction: ctx.jurisdiction,
              category: 'CONTRACTS',
              title: 'Kuwait Mandatory 5% Contract Tax Retention Clause Missing',
              description: `Contract in Kuwait must explicitly specify 5% statutory retention pending Ministry of Finance Tax Clearance Certificate.`,
              trigger: `Kuwait contract lacks mandatory statutory 5% tax retention clause under Law No. 2 of 2008.`,
              evidence: [
                {
                  id: `ev-kw-cnt-${contract.id}`,
                  type: 'KUWAIT_CONTRACT',
                  description: `Contract ID: ${contract.id}`,
                  legalCitation: 'Kuwait Income Tax Decree No. 3 of 1955 (amended 2008), Article 37',
                },
              ],
              impact: 'HIGH',
              financialExposureAmount: Number((contract.value * 0.05).toFixed(2)),
              currency,
              likelihood: 'HIGH',
              dueDate: this.calculateDueDate(14),
              resolution: 'Amend contract to include mandatory 5% tax retention clause payable only upon receipt of official MoF Tax Clearance Certificate.',
              source: 'TAX_ENGINE',
              tags: ['Kuwait', 'Contracts', 'Retention', 'MoF'],
            })
          );
        }
      }
    }

    // ==========================================
    // 7. DOCUMENTATION RISKS
    // ==========================================
    if (ctx.documents) {
      for (const doc of ctx.documents) {
        if (doc.expiryDate && new Date(doc.expiryDate) < new Date()) {
          risks.push(
            this.buildRiskItem({
              tenantId: ctx.tenantId,
              entityId: ctx.entityId,
              jurisdiction: ctx.jurisdiction,
              category: 'DOCUMENTATION',
              title: `Expired Statutory Document on Record (${doc.type})`,
              description: `Statutory document '${doc.type}' expired on ${doc.expiryDate}. Transactions relying on this document risk statutory non-compliance.`,
              trigger: `Document expiry date (${doc.expiryDate}) has passed current date.`,
              evidence: [
                {
                  id: `ev-doc-exp-${doc.type}`,
                  type: 'DOCUMENT_METADATA',
                  description: `Document Type: ${doc.type}, Expiry: ${doc.expiryDate}`,
                  legalCitation: 'Statutory Recordkeeping Requirements (Minimum 5-year retention)',
                },
              ],
              impact: 'HIGH',
              financialExposureAmount: 10000,
              currency,
              likelihood: 'HIGH',
              dueDate: this.calculateDueDate(7),
              resolution: 'Upload renewed and attested official document to the compliance registry.',
              source: 'COMPLIANCE_MONITOR',
              tags: ['Documentation', 'Expiry', 'KYC', 'Commercial Registration'],
            })
          );
        }
      }
    }

    // ==========================================
    // 8. COMPLIANCE RISKS (Deadlines & Penalties)
    // ==========================================
    if (ctx.complianceDeadlines) {
      for (const deadline of ctx.complianceDeadlines) {
        const daysDiff = Math.ceil((new Date(deadline.dueDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
        if (deadline.status === 'OVERDUE' || daysDiff < 0) {
          risks.push(
            this.buildRiskItem({
              tenantId: ctx.tenantId,
              entityId: ctx.entityId,
              jurisdiction: ctx.jurisdiction,
              category: 'COMPLIANCE',
              title: `Overdue Statutory Tax Filing (${deadline.taxType}) — Penalty Exposure Active`,
              description: `Statutory ${deadline.taxType} filing due on ${deadline.dueDate} is OVERDUE. Late filing fines and monthly interest accrue under statutory law.`,
              trigger: `Statutory deadline (${deadline.dueDate}) passed without completed electronic submission.`,
              evidence: [
                {
                  id: `ev-comp-${deadline.id}`,
                  type: 'CALENDAR_RECORD',
                  description: `Filing ID: ${deadline.id}, Tax Type: ${deadline.taxType}, Due: ${deadline.dueDate}`,
                  legalCitation: 'Tax Authority Statutory Penalties Schedule',
                },
              ],
              impact: 'CRITICAL',
              financialExposureAmount: 25000,
              currency,
              likelihood: 'CERTAIN',
              dueDate: this.calculateDueDate(1),
              resolution: 'Submit overdue statutory filing via the electronic tax portal immediately to stop penalty accrual.',
              source: 'COMPLIANCE_MONITOR',
              tags: ['Compliance', 'Filing', 'Overdue', 'Penalties'],
            })
          );
        } else if (daysDiff <= 5 && deadline.status === 'PENDING') {
          risks.push(
            this.buildRiskItem({
              tenantId: ctx.tenantId,
              entityId: ctx.entityId,
              jurisdiction: ctx.jurisdiction,
              category: 'COMPLIANCE',
              title: `Impending Statutory Filing Due in ${daysDiff} Days (${deadline.taxType})`,
              description: `Statutory deadline for ${deadline.taxType} is due on ${deadline.dueDate}. Preparation of working papers required.`,
              trigger: `Deadline is within 5 days of statutory due date.`,
              evidence: [
                {
                  id: `ev-comp-imp-${deadline.id}`,
                  type: 'CALENDAR_RECORD',
                  description: `Filing ID: ${deadline.id}, Tax: ${deadline.taxType}, Due: ${deadline.dueDate}`,
                },
              ],
              impact: 'MEDIUM',
              financialExposureAmount: 5000,
              currency,
              likelihood: 'HIGH',
              dueDate: deadline.dueDate,
              resolution: 'Finalize tax calculation workpapers and schedule electronic payment.',
              source: 'COMPLIANCE_MONITOR',
              tags: ['Compliance', 'Upcoming Deadline'],
            })
          );
        }
      }
    }

    // ==========================================
    // 9. DATA QUALITY RISKS
    // ==========================================
    if (ctx.transaction) {
      if (!ctx.transaction.taxNumber || ctx.transaction.taxNumber.trim().length < 5) {
        risks.push(
          this.buildRiskItem({
            tenantId: ctx.tenantId,
            entityId: ctx.entityId,
            jurisdiction: ctx.jurisdiction,
            category: 'DATA_QUALITY',
            title: 'Missing Counterparty Tax Identification Number (TRN / TIN)',
            description: `Transaction reference '${ctx.transaction.reference}' is missing verified counterparty Tax Identification Number.`,
            trigger: `Tax identification number is empty or malformed.`,
            evidence: [
              {
                id: 'ev-dq-01',
                type: 'LEDGER_VALIDATION',
                description: `Counterparty: ${ctx.transaction.customerName || ctx.transaction.vendorName}, TRN: Empty`,
              },
            ],
            impact: 'LOW',
            financialExposureAmount: 1000,
            currency,
            likelihood: 'HIGH',
            dueDate: this.calculateDueDate(7),
            resolution: 'Update counterparty master record with certified TRN/TIN certificate.',
            source: 'TRANSACTION_SCREENING',
            tags: ['Data Quality', 'TRN', 'TIN'],
          })
        );
      }
    }

    // ==========================================
    // 10. REGULATORY CHANGE RISKS
    // ==========================================
    if (ctx.jurisdiction === 'AE' || ctx.jurisdiction === 'SA' || ctx.jurisdiction === 'QA') {
      risks.push(
        this.buildRiskItem({
          tenantId: ctx.tenantId,
          entityId: ctx.entityId,
          jurisdiction: ctx.jurisdiction,
          category: 'REGULATORY_CHANGE',
          title: 'OECD Pillar Two GloBE (15% Minimum Top-Up Tax) Implementation Monitoring',
          description: `Multinational enterprises with consolidated revenue exceeding EUR 750M must prepare for Qualified Domestic Minimum Top-Up Tax (QDMTT).`,
          trigger: `GCC jurisdictions enacting Pillar Two GloBE minimum tax legislation effective 2025/2026.`,
          evidence: [
            {
              id: 'ev-reg-01',
              type: 'STATUTORY_CIRCULAR',
              description: `Pillar Two GloBE Model Rules, Article 5 & Regional Minimum Tax Enactments`,
              legalCitation: 'OECD/G20 Inclusive Framework on BEPS',
            },
          ],
          impact: 'MEDIUM',
          financialExposureAmount: 50000,
          currency,
          likelihood: 'MEDIUM',
          dueDate: this.calculateDueDate(90),
          resolution: 'Perform Transitional CbCR Safe Harbor assessment and calculate Effective Tax Rate (ETR) by constituent entity.',
          source: 'AUDIT_CHECK',
          tags: ['Regulatory Change', 'Pillar Two', 'GloBE', 'QDMTT', 'OECD'],
        })
      );
    }

    // Build Aggregations
    const breakdownByCategory: Record<RiskCategory, number> = {
      CORPORATE_TAX: 0,
      VAT: 0,
      WHT: 0,
      TP: 0,
      PE: 0,
      CONTRACTS: 0,
      DOCUMENTATION: 0,
      COMPLIANCE: 0,
      DATA_QUALITY: 0,
      REGULATORY_CHANGE: 0,
    };

    const breakdownBySeverity: Record<RiskSeverity, number> = {
      CRITICAL: 0,
      HIGH: 0,
      MEDIUM: 0,
      LOW: 0,
    };

    let totalExposure = 0;
    for (const r of risks) {
      breakdownByCategory[r.category] = (breakdownByCategory[r.category] || 0) + 1;
      breakdownBySeverity[r.impact] = (breakdownBySeverity[r.impact] || 0) + 1;
      totalExposure += r.financialExposureAmount;
    }

    return {
      evaluationId,
      timestamp: now,
      totalRisksFound: risks.length,
      totalFinancialExposure: Number(totalExposure.toFixed(2)),
      currency,
      breakdownByCategory,
      breakdownBySeverity,
      risks,
    };
  }

  private buildRiskItem(data: {
    tenantId: string;
    entityId: string;
    jurisdiction: string;
    category: RiskCategory;
    title: string;
    description: string;
    trigger: string;
    evidence: RiskEvidenceItem[];
    impact: RiskSeverity;
    financialExposureAmount: number;
    currency: string;
    likelihood: RiskLikelihood;
    dueDate: string;
    resolution: string;
    source: 'TAX_ENGINE' | 'AUDIT_CHECK' | 'TRANSACTION_SCREENING' | 'COMPLIANCE_MONITOR';
    tags: string[];
  }): TaxRiskItem {
    const riskId = `RSK-${data.jurisdiction}-${data.category.substring(0, 3)}-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    const now = new Date().toISOString();

    return {
      riskId,
      tenantId: data.tenantId,
      entityId: data.entityId,
      jurisdiction: data.jurisdiction,
      category: data.category,
      title: data.title,
      description: data.description,
      trigger: data.trigger,
      evidence: data.evidence,
      impact: data.impact,
      financialExposureAmount: data.financialExposureAmount,
      currency: data.currency,
      likelihood: data.likelihood,
      status: 'OPEN',
      dueDate: data.dueDate,
      resolution: data.resolution,
      source: data.source,
      tags: data.tags,
      history: [
        {
          transitionId: `trans-${Date.now()}`,
          fromStatus: 'OPEN',
          toStatus: 'OPEN',
          actorId: 'system-risk-engine',
          actorRole: 'SYSTEM',
          timestamp: now,
          note: `Risk automatically detected and registered from ${data.source}.`,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
  }

  private calculateDueDate(daysFromNow: number): string {
    const d = new Date();
    d.setDate(d.getDate() + daysFromNow);
    return d.toISOString().substring(0, 10);
  }
}
