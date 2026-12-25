# Commercial Release Backlog

**Last Updated:** 2026-12-20

## P0 — Mandatory Before Production Cutover

1. **Provision Live PostgreSQL 16 + pgvector & Execute RLS Tests**: Run migrations `001`–`005` on PG16, verify `FORCE ROW LEVEL SECURITY` with non-superuser app role, and execute cross-tenant negative tests with real PG connections.
2. **Migrate Remaining Legacy `/api/v1/*` Controllers**: Replace remaining in-memory `DatabaseEngine` usage in `apps/api/src/modules/controllers.ts` with durable PostgreSQL/SQLite persistence (already completed for `ComplianceController`, `DocumentsController`, `NotificationsController`).
3. **KMS-Managed `VAULT_ENCRYPTION_KEY` & Object Storage**: Enforce encrypted vault storage in production (`fail-closed` startup check when `NODE_ENV=production`) and bind S3/MinIO-compatible object storage adapter.
4. **Upgrade Remaining Transitive Dependencies**: Monitor/patch `body-parser` (`>=1.20.9`), `source-map-js` (`>=1.2.2`), `ws` (`>=8.23.0`), and `qs` once upstream releases allow clean resolution.
5. **External Tax SME Sign-Off (QA, BH, OM, KW)**: Complete legal review and statutory rule verification before flipping `certification_status` from `PENDING_LEGAL_SME_REVIEW` to `CERTIFIED_LAUNCH`.
6. **External Security Testing**: Conduct third-party penetration test, DAST scan, and container image scan in staging.

## P1 — Required for Enterprise Customer Onboarding

1. **Live OIDC / Enterprise SSO Credentials**: Provision Entra ID / Okta / Auth0 tenant (`AUTH_ISSUER_URL`, `AUTH_CLIENT_ID`, `AUTH_AUDIENCE`, `OIDC_JWKS_URI`) and implement live JWKS token exchange in `OidcSsoAdapter.verifyExternalIdToken()`.
2. **Enable GCP Billing for Live Gemini OCR/Classification**: Resolve upstream HTTP `403` free-tier billing restriction so non-XML PDF/image OCR runs live.
3. **Live Docker / Kubernetes Build & Smoke Verification**: Build `Dockerfile.api`, `Dockerfile.web`, `Dockerfile.ai-service` in CI/CD with live `uvicorn` AI service integration test.
4. **Enable Strict TypeScript Flags**: Incrementally turn on `strictNullChecks`, `noUncheckedIndexedAccess`, and `exactOptionalPropertyTypes` in root `tsconfig.json`.
5. **Automated Headless Browser E2E**: Add Playwright/Cypress coverage across all 6 tabs of `LiveWorkflowView` (including Arabic RTL and dark mode).

## P2 — Operational & Product Enhancements

1. Wire distributed Redis rate limiting and BullMQ workers for scheduled compliance reminders and malware scanning (ClamAV sidecar).
2. Migrate RAG term-vector embeddings to live dense embeddings stored in PG16 `pgvector`.
3. Add ERP webhook/API connectors (SAP/Oracle/NetSuite) behind versioned integration contracts.
