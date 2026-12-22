# Tax Rule Governance

**Last Updated:** 2026-12-20

## 6-GCC Certification Matrix

Only jurisdictions with approved statutory launch verification are marked `CERTIFIED_LAUNCH`. All other jurisdictions remain explicitly flagged `PENDING_LEGAL_SME_REVIEW` and trigger human-review warnings in both the API and RAG retrieval layer.

| Code | Jurisdiction | Currency Precision | Launch Status | Governance Notes |
| --- | --- | --- | --- | --- |
| `AE` | United Arab Emirates (FTA) | 2 decimals (`AED`) | `CERTIFIED_LAUNCH` | 10/10 golden vectors pass; Federal Decree-Law No. 8 of 2017 & RCM rules verified against seeded catalog |
| `SA` | Saudi Arabia (ZATCA) | 2 decimals (`SAR`) | `CERTIFIED_LAUNCH` | 10/10 golden vectors pass; 15% VAT, WHT rates (5%/15%/20%), UBL XML parsing verified |
| `QA` | Qatar (GTA) | 2 decimals (`QAR`) | `PENDING_LEGAL_SME_REVIEW` | 10/10 golden vectors pass as configured; requires Qatari legal/tax SME sign-off before production filing |
| `BH` | Bahrain (NBR) | 3 decimals (`BHD`) | `PENDING_LEGAL_SME_REVIEW` | 10/10 golden vectors pass as configured; requires Bahraini legal/tax SME sign-off |
| `OM` | Oman (OTA) | 3 decimals (`OMR`) | `PENDING_LEGAL_SME_REVIEW` | 10/10 golden vectors pass as configured; requires Omani legal/tax SME sign-off |
| `KW` | Kuwait (MoF) | 3 decimals (`KWD`) | `PENDING_LEGAL_SME_REVIEW` | 10/10 golden vectors pass as configured; requires Kuwaiti legal/tax SME sign-off |

## Governance Lifecycle Enforced in Code

Implemented in `apps/api/src/modules/e2e/enterprise.router.ts` backed by `e2e_tax_rules` (19 seeded rules across 6 GCC countries):

1. `DRAFT` — Created via `POST /api/v1/e2e/tax-rules` (`admin.tax_rules.manage`). Requires `ruleId`, `jurisdiction`, `title`, `officialSource`, `statutoryCitation`, and ISO `effectiveFrom`. Defaults to `PENDING_LEGAL_SME_REVIEW`.
2. `IN_REVIEW` — Submitted via `POST /api/v1/e2e/tax-rules/:id/submit-review`.
3. `APPROVED` — Approved via `POST /api/v1/e2e/tax-rules/:id/approve`. **Segregation of Duties enforced:** author self-approval returns `403 SOD_VIOLATION` and writes an audit event. Passing `legalSmeVerified: true` promotes `certification_status` to `CERTIFIED_LAUNCH`.
4. `PUBLISHED` — Published via `POST /api/v1/e2e/tax-rules/:id/publish`. Only `PUBLISHED` rules are selected by effective-dated recalculation (`POST /api/v1/e2e/transactions/:id/recalculate`).

## Calculation & AI Citation Integrity

- Minor-unit integer arithmetic avoids floating-point drift (`decimalToMinor('1.005', 'AED') === 101`, 3-decimal precision for `BHD`/`OMR`/`KWD`).
- Every calculation stores a SHA-256 `calculation_hash`, rule ID, version, statutory citation, and certification status in `e2e_tax_calculations`.
- Hybrid RAG retrieval (`POST /api/v1/e2e/rag/search`) sets `autonomousFilingAllowed: false` on every response, escalates unverified jurisdictions (`JURISDICTION_SOURCE_PENDING_LEGAL_SME_VERIFICATION`), and returns empty results instead of fabricating citations on unmatched queries.
