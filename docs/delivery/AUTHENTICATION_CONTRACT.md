# Authentication & Session Contract (A1)

## Token & Cookie Architecture
- **Access Token:** RS256 JWT (`iss: gcc-tax-e2e`, `aud: gcc-tax-api`, 3600s TTL), persisted in server-side `e2e_sessions` by SHA-256 `token_hash` and held **strictly in JS memory** on the frontend (`WorkspaceContext`). Never stored in `localStorage` or `sessionStorage`.
- **Refresh Token:** Opaque 40-byte `base64url` token (7-day TTL; 24-hour TTL for demo sessions), stored in `e2e_refresh_tokens` with `family_id` reuse detection and `access_token_hash` linkage.
- **HttpOnly Refresh Cookie:** `gcc_refresh_token` (`HttpOnly; SameSite=Lax; Path=/api/v1/e2e/auth`, `Secure` in production/HTTPS). Issued on login, demo-login, refresh rotation, and organization switch; cleared on logout, logout-all, and invalid/reused/expired refresh.

## Endpoints (`/api/v1/e2e`)
| Endpoint | Method | Auth | Behaviour |
| --- | --- | --- | --- |
| `/auth/status` | `GET` | Public | Returns `bootstrapClaimed`, `bootstrapEnabled`, `persistenceEngine`, `jwtAlgorithm`, `demoLoginEnabled`. |
| `/auth/login` | `POST` | Public | Verifies scrypt password + optional TOTP MFA; issues RS256 `accessToken`, `refreshToken`, `user`, and sets `gcc_refresh_token` cookie. |
| `/auth/demo-login` | `POST` | Public (if enabled) | Issues synthetic `.demo` session with `isDemoSession: true` and `gcc_refresh_token` cookie. |
| `/auth/refresh` | `POST` | Public (token/cookie) | Accepts `body.refreshToken` or `gcc_refresh_token` cookie; rotates pair, revokes prior `access_token_hash`, detects reuse (revokes entire family), sets rotated cookie. |
| `/auth/logout` | `POST` | Bearer | Revokes active `e2e_sessions` row and linked `e2e_refresh_tokens`, clears `gcc_refresh_token` cookie. |
| `/auth/logout-all` | `POST` | Bearer | Revokes all sessions & refresh tokens for `(user_id, tenant_id)`, clears `gcc_refresh_token` cookie. |
| `/auth/me` | `GET` | Bearer | Returns `{ user, tenant, assignments, memberships, entitlements }`. |
| `/organizations/switch` | `POST` | Bearer | Validates active membership in target tenant, issues new tenant-scoped RS256 token + `gcc_refresh_token` cookie. |
| `/rbac/effective-access` | `GET` | Bearer | Resolves effective roles, permissions, `enabledModules`, `authorizedRoutes`, and `clientScope`. |
