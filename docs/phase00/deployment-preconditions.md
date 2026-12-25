# Phase 00 — Deployment Preconditions & Exposure Assessment (DC)

**Date:** 2026-12-24  
**Scope:** Deployment control verification for demo authentication exposure prior to any staging/production promotion.  
**Execution constraint:** Documentation only. No session revocation, JWT signing key rotation, or deployment was executed in this run.

---

## 1. Verdict

**`INSUFFICIENT EVIDENCE — OPERATOR ATTESTATION REQUIRED`**

Repository source inspection confirms **code-level prior exposure risk in non-production environments**, while confirming **production default gating was documented** — however, this workspace contains **no git history, deployment logs, hosting configuration, or runtime audit logs** to verify whether any deployed/shared environment actually ran with demo login enabled.

---

## 2. Supporting Repository Evidence

| Finding | Evidence Reference |
| --- | --- |
| Current code is fail-closed (`ENABLE_DEMO_LOGIN=true` required in all envs; production also requires `ALLOW_DEMO_LOGIN_IN_PROD=true`; `u-superadmin` removed from `DEMO_PERSONA_DIRECTORY`). | `apps/api/src/modules/e2e/e2e.router.ts:63-80` |
| Prior non-production default was **ON** (pre-Phase 00 regression script deleted `ENABLE_DEMO_LOGIN` in `NODE_ENV=development` and asserted `demoLoginEnabled === true`). | `scripts/verify-d4-d7-implementation.ts:60-85` |
| Prior production guard was documented and tested as **OFF by default** (`403` when `NODE_ENV=production` without `ALLOW_DEMO_LOGIN_IN_PROD`). | `scripts/verify-d4-d7-implementation.ts:113-120`, `docs/delivery/RELEASE_READINESS.md:36` |
| `.env.example` leaves `ENABLE_DEMO_LOGIN=` and `ALLOW_DEMO_LOGIN_IN_PROD=` unset (empty). | `.env.example:38-39` |
| Pre-Phase 00 `DEMO_PERSONA_DIRECTORY` included `u-superadmin` / `SUPER_ADMIN` (remediated in Phase 00; recorded as baseline cross-check `F-03` / `F-11`). | Phase 00 baseline & `tests/security/phase00-containment.test.ts` (`T-03`) |
| No `.env`, `.env.local`, `.env.production`, or `.git` directory exists in this workspace. | Repo root directory inventory (`ls -la .env*`) |

---

## 3. Required Operator Attestation (Hold Deployment Until Answered)

Before promoting any build beyond local development, the operator must answer and sign off on the following questions for **every** non-local environment (preview, staging, UAT, production):

1. Was any reachable preview, staging, UAT, or production URL ever deployed with `NODE_ENV != production` prior to Phase 00 hardening? (`Yes / No / Unknown`)
2. Was any production environment ever deployed with `ENABLE_DEMO_LOGIN=true` and/or `ALLOW_DEMO_LOGIN_IN_PROD=true`? (`Yes / No / Unknown`)
3. Were any long-lived refresh tokens, cookies, or RS256 access tokens issued by an instance running pre-Phase 00 code? (`Yes / No / Unknown`)
4. Are persistent RS256 JWT signing keys (`JWT_PRIVATE_KEY_*` / `JWT_PUBLIC_KEY_*`) shared across any pre-Phase 00 and post-Phase 00 environment? (`Yes / No / Unknown`)

---

## 4. Mandatory Pre-Deployment Actions (Do NOT Execute Automatically)

- **If ANY question above is answered `Yes` or `Unknown` (treat as `PRIOR EXPOSURE CONFIRMED`):**
  1. Revoke all active sessions in `e2e_sessions` (`UPDATE e2e_sessions SET is_revoked = 1`) and all refresh tokens in `e2e_refresh_tokens`.
  2. Rotate RS256 JWT signing keys (`JWT_PRIVATE_KEY_PEM`/`PATH`, `JWT_PUBLIC_KEY_PEM`/`PATH`) and `JWT_SECRET` (if legacy routes are ever referenced), and restart API instances with `REQUIRE_PERSISTENT_JWT_KEYS=true`.
  3. Confirm `ENABLE_DEMO_LOGIN` and `ALLOW_DEMO_LOGIN_IN_PROD` are unset or `false` in deployment environment variables.
  4. Record the rotation date, key ID (`kid`), environment name, and approver signature below.
- **If ALL questions above are answered `No` with supporting deployment logs:**
  1. Attach the hosting environment variable history / deployment attestation reference below so future audits do not re-open this item.

---

## 5. Verification Step (After Operator Execution)

1. Call `GET /api/v1/e2e/auth/status` on the deployed environment and confirm `demoLoginEnabled: false` and `authenticated: false` with no account/tenant metadata.
2. Call `POST /api/v1/e2e/auth/demo-login` and confirm HTTP `403`.
3. Present a previously issued pre-rotation JWT/refresh token to `GET /api/v1/e2e/auth/me` and `POST /api/v1/e2e/auth/refresh` and confirm HTTP `401`.
4. Confirm `/api/v1/e2e/security/capabilities` (authenticated) returns accurate runtime states.

---

## 6. Operator Sign-Off Record (Blank — Pending Execution)

- **Environment:** `______________________`
- **Attestation Result:** `[ ] PRIOR EXPOSURE CONFIRMED   [ ] NO PRIOR EXPOSURE`
- **Sessions Revoked At (UTC):** `______________________`
- **New JWT Key ID (`kid`):** `______________________`
- **Approved By:** `______________________`  **Date:** `______________________`
