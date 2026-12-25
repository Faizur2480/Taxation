# Deterministic Rules Engine vs. AI Orchestration
## Separation of Concerns & Guardrails

---

### 1. The Core Architectural Boundary

In the **GCC Business Tax & Compliance Intelligence Platform**, tax law compliance requires absolute mathematical precision, deterministic repeatability, and legal defensibility.

```
+----------------------------------------------------------------------------------------------------+
|                                    INPUT: TRANSACTION & CONTEXT                                    |
| (Amount: 500,000 QAR | Service: Cross-Border IT Consulting | Vendor: UAE Entity | Payer: Qatar Co) |
+-------------------------------------------------+--------------------------------------------------+
                                                  |
                         +------------------------+------------------------+
                         |                                                 |
+------------------------v-----------------------+  +----------------------v-------------------------+
|      DETERMINISTIC TAX RULES ENGINE            |  |         AI ORCHESTRATION LAYER (FastAPI)       |
|            (TypeScript Service)                |  |              (RAG + Gemini Engine)             |
|                                                |  |                                                |
| 1. Evaluates Qatar Law No. 24 of 2018 (CIT)    |  | 1. Extracts contract clauses & SLA terms       |
| 2. Checks GTA Article 33 WHT Matrix:           |  | 2. Searches Qatar-UAE Double Tax Treaty (DTT)  |
|    - Technical/Management Services: 5% WHT     |  | 3. Verifies PE (Permanent Establishment) risks |
| 3. Computes:                                   |  | 4. Synthesizes executive compliance brief      |
|    - Base Amount: 500,000 QAR                  |  | 5. Formats structured output with tags:        |
|    - WHT Rate: 5.000%                          |  |    [FACT] [RULE] [CALC] [OPINION]              |
|    - WHT Due: 25,000 QAR                       |  | 6. Strictly attaches rule references & quotes  |
|    - Net Payable: 475,000 QAR                  |  |                                                |
| 4. Outputs immutable Calculation DTO           |  |                                                |
+------------------------+-----------------------+  +----------------------+-------------------------+
                         |                                                 |
                         +------------------------+------------------------+
                                                  |
+-------------------------------------------------v--------------------------------------------------+
|                                  COMBINED AUDIT-DEFENSIBLE OUTPUT                                  |
| - Verified Math: 25,000 QAR WHT (Rule: QA-GTA-WHT-SERV-01 v2026.1)                                 |
| - Legal Citation: Qatar State Law No. 24 of 2018, Executive Regulations Art. 33                    |
| - Actionable Next Step: File Form WHT-01 in Dhareeba portal before 16th of following month         |
+----------------------------------------------------------------------------------------------------+
```

---

### 2. Guardrails Against Hallucination

1. **No Calculation by LLM:** If a prompt asks the AI "What is the tax amount?", the AI service dispatches the request to the TypeScript Deterministic Engine first, then injects the computed numbers into the response context as locked variables.
2. **Citation Verification:** Every legal claim must resolve to an indexed Gazette or Authority Circular ID in `pgvector`. Any citation with a confidence score below 0.88 is flagged with `[UNVERIFIED_SOURCE]`.
3. **Mandatory Classification Tags:**
   - `[FACT]`: Direct quote from uploaded invoice/contract.
   - `[RULE]`: Codified law (e.g., UAE Federal Decree-Law No. 47 of 2022 Article 3).
   - `[CALCULATION]`: Deterministically evaluated numeric result.
   - `[ASSUMPTION]`: Missing context assumed (e.g., "Assumed vendor is not a tax resident in Qatar").
   - `[AI_INTERPRETATION]`: AI reasoning based on similar precedents.
   - `[PROFESSIONAL_OPINION]`: Advisory sign-off requirement.

---

### 3. Jurisdiction Rule Pack Interface Specification

```typescript
export interface JurisdictionRulePack {
  jurisdictionCode: 'QA' | 'AE' | 'SA' | 'BH' | 'OM' | 'KW';
  rulePackVersion: string;
  effectiveFrom: string;
  effectiveTo?: string;
  taxAuthorityName: string;
  officialPortalName: string; // e.g. 'Dhareeba', 'EmaraTax', 'ZATCA Fatoora'
  supportedTaxTypes: Array<'VAT' | 'WHT' | 'CIT' | 'ZAKAT' | 'QFZP' | 'EXCISE'>;
  
  validateTransaction(tx: TransactionPayload): ValidationResult;
  calculateVAT(tx: TransactionPayload): VATResult;
  calculateWHT(tx: TransactionPayload): WHTResult;
  calculateCIT?(entity: EntityTaxProfile, financialPeriod: Period): CITResult;
  calculateZakat?(entity: EntityTaxProfile, zakatBase: ZakatBaseInput): ZakatResult;
  evaluatePERisk(tx: TransactionPayload, contract: ContractDetails): PERiskAssessment;
  getFilingDeadlines(period: Period): FilingDeadline[];
  getRequiredEvidenceTypes(taxType: string, txCategory: string): EvidenceRequirement[];
}
```
