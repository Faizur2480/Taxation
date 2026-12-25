# Operations Runbook

**Last Updated:** 2026-12-20

## 1. Local & Container Startup

- **Platform dev/preview server**: Managed on port `3000` (uses `server.ts` mounting Express + Vite).
- **Build & verify**:
  - `npm run build` — production Vite SPA + server bundle
  - `npm run lint` — `tsc --noEmit`
  - `npm test` — 255 core/golden/accounting/security tests
  - `npm run test:g3-g7` — 21 live G3–G7 acceptance tests
  - `npm run test:e2e` — 29 Wave B–F enterprise E2E tests
  - `python3 -m py_compile apps/ai-service/main.py` — AI service syntax check

## 2. Health, Readiness & Metrics Endpoints

- `GET /healthz` — Live SQLite `SELECT 1` probe + process uptime
- `GET /readiness` — SQLite status, vault writability & encryption state, PostgreSQL adapter probe, OIDC mode, rule & RAG source counts
- `GET /metrics` — Prometheus-format metrics (`http_requests_total`, `http_errors_total`, `p95_latency_ms`, `process_resident_memory_mb`, `process_uptime_seconds`)

## 3. Backup & Restore Procedure (SQLite WAL)

1. Run `npm run db:backup` (or call `POST /api/v1/e2e/admin/backup` as `SUPER_ADMIN` with `admin.tenant.manage`).
2. Script executes online `VACUUM INTO` into `DATABASE_BACKUP_DIR` (default `data/backups/`), writes a `.sha256` manifest, runs `PRAGMA integrity_check` on source and isolated temp restore, and verifies exact table row counts match.
3. **Restore steps**: Stop application server, verify backup SHA-256 against manifest, copy backup file to `SQLITE_DB_PATH`, remove stale `-wal`/`-shm` sidecars, restart server, verify `/readiness` and `GET /api/v1/e2e/audit/verify`.

## 4. Key Rotation & Incident Response

- **Vault Key (`VAULT_ENCRYPTION_KEY`)**: Never lose or rotate in place without re-encrypting stored files — GCM decryption authenticates every file with its IV and tag.
- **Compromised Session / Token Replay**: Replaying a rotated refresh token automatically revokes the entire token family (`401`). For manual incident containment, call `POST /api/v1/e2e/auth/logout-all` to revoke all active sessions and refresh tokens for the user.
- **Audit Tamper Investigation**: Call `GET /api/v1/e2e/audit/verify` to validate the per-tenant SHA-256 hash chain; SQLite triggers prevent `DELETE` on `e2e_audit_logs`.
- **Legal Hold**: Toggle hold via `POST /api/v1/e2e/documents/:id/legal-hold` (requires mandatory reason) to block deletion (`409`) and new version overwrites (`409`) during audits.
