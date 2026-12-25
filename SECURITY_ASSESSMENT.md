# Security Assessment

**Assessment Date:** 2026-12-20  
**Scope:** Static review, runtime E2E negative tests, dependency audit (`bun audit`)

## Verified Application Controls

1. **Authentication & Session Lifecycle**: Per-user salted `scrypt` password hashing, RS256 signed JWTs, RFC 6238 TOTP MFA enrollment/verification, opaque refresh-token rotation with family replay detection (replaying a rotated token returns `401` and revokes sibling tokens in the family), and `logout-all` revocation (`npm run test:e2e` checks 1d–1g).
2. **Access Control & Segregation of Duties (SoD)**: Default-deny RBAC middleware across protected routes; rule authors cannot self-approve tax rules (`403`); obligation creators cannot self-approve filings (`403`); accountants cannot self-post journal entries; UAE consultant ethical wall blocks access to SA entity (`test:g3-g7`, `test:e2e`).
3. **Multi-Tenant Isolation**: Server-derived `tenantId` from verified JWT claims on every `/api/v1/e2e/*` query and write; cross-tenant document integrity checks, legal holds, report downloads, compliance transitions, and tenant-ingested RAG policies return `404` or zero cross-tenant hits (`test:e2e` 2c, 5, 6c).
4. **Encrypted Document Vault & Integrity**: When `VAULT_ENCRYPTION_KEY` (64 hex chars) is configured, uploaded files are encrypted at rest with AES-256-GCM (per-file IV + auth tag). Raw disk bytes do not contain plaintext, SHA-256 integrity checks pass, and single-byte ciphertext tampering causes authenticated decryption failure (`test:e2e` 2a, 2b, 2f). File paths are confined via `path.resolve` + `path.sep` check.
5. **Immutable Audit Trail**: Append-only `e2e_audit_logs` protected by SQLite `DELETE` trigger and per-tenant SHA-256 hash chain; verified valid across 38 events in `test:e2e` check 8.
6. **Transport & Browser Headers**: Express responses include `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`. Auth tokens in the React frontend are held strictly in memory (never `localStorage`/`sessionStorage`).
7. **Idempotency & Safe Reversals**: `Idempotency-Key` header handling prevents duplicate tax recalculations and draft journal entries (`X-Idempotent-Replay: true`). Posted journals can only be reversed atomically in open periods; locked periods reject reversals with `409`.
8. **AI Guardrails**: Prompt firewall blocks injection payloads (`400`); RAG retrieval flags unverified/unmatched queries with `requiresHumanReview: true` and `autonomousFilingAllowed: false`. Python AI service enforces `AI_SERVICE_INTERNAL_TOKEN` Bearer auth and `X-Tenant-Id` header validation.

## Dependency Audit (`bun audit`)

Upgrading `vite` to `^8.3.7` reduced total reported advisories from **11 (1 critical, 4 high, 5 moderate, 1 low)** to **4 (0 critical, 3 high, 1 moderate)** transitive dependencies:

| Package | Severity | Path | Advisory |
| --- | --- | --- | --- |
| `body-parser@1.20.8` | High | `express > body-parser` | GHSA-27r3-jxmh-p828 (compressed body trailing bytes DoS, fixed in `>=1.20.9`) |
| `source-map-js@1.2.1` | High | `@tailwindcss/vite`, `autoprefixer`, `vite` | GHSA-68fv-2mgg-jv7q (event-loop DoS via indexed source maps, fixed in `>=1.2.2`) |
| `ws@8.22.0` | High | `@google/genai > ws` | GHSA-37g9-w4hg-h9qr (unbounded automatic pong memory exhaustion, fixed in `>=8.23.0`) |
| `qs@6.16.0` | Moderate | `express > body-parser > qs` | GHSA-6pq8-jhm2-2vcw (`arrayFormat: 'comma'` uncaught TypeError) |

## Remaining Security Gaps & External Requirements

- **Vault Key Operations**: If `VAULT_ENCRYPTION_KEY` is omitted in non-production environments, files are stored unencrypted (`encrypted = 0`) to prevent restart data loss. Production MUST enforce a KMS-managed 32-byte key.
- **PostgreSQL RLS Runtime Proof**: Migration `005_compliance_rag_governance.sql` defines `FORCE ROW LEVEL SECURITY`, but live execution against PostgreSQL 16 has NOT been performed in this environment.
- **Legacy `/api/v1/*` Surface**: Most legacy routes still read from in-memory `DatabaseEngine` rather than durable SQLite/PostgreSQL.
- **No External Pen Test / DAST / SOC 2**: No formal third-party penetration test, container vulnerability scan, or compliance certification has been executed.
- **Root TypeScript Strictness**: `tsconfig.json` does not currently enable `strictNullChecks`, `noUncheckedIndexedAccess`, or `exactOptionalPropertyTypes`.
