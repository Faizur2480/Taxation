# Assumptions — GCC Business Tax & Compliance Intelligence Platform

## Business Assumptions
- **GCC Market Focus**: The platform serves the 6 GCC member states (Qatar, UAE, Saudi Arabia, Bahrain, Oman, Kuwait) with tax calculation and compliance capabilities.
- **Multi-tenant Architecture**: The platform must enforce strict row-level security (RLS) per tenant, with ethical walls between advisory firm consultants and clients.
- **Regulatory Compliance**: All jurisdictions require legal SME sign-off before production filing; some are CERTIFIED_LAUNCH, others PENDING_LEGAL_SME_REVIEW.

## Technical Assumptions
- **Primary Persistence**: SQLite WAL is the default/POC persistence engine; PostgreSQL 16 with pgvector is the target enterprise database (pending infrastructure provisioning).
- **Runtime Environment**: Node.js 22 with Bun package manager; TypeScript strict mode; Vite 8 for frontend build; Express for API server.
- **AI Service**: Python FastAI service is optional; when configured, it uses internal Bearer token auth and X-Tenant-Id validation.
- **Design System**: TailwindCSS 4 with custom design tokens (navy, champagne gold, sage); Manrope, Public Sans, Noto Sans Arabic, JetBrains Mono fonts; light/dark mode; Arabic RTL support.

## Environmental Assumptions
- **Local Development**: No Docker daemon available; local SQLite used for persistence.
- **Production Readiness**: Live PostgreSQL 16/Rls verification requires provisioned instance; external provider credentials (OIDC, AI/document-intelligence, bank-feed) are pending.
- **Test Environment**: Full regression suite (412 checks) passes on disposable CI instances; browser E2E exercises built dist/ bundle against real Express + SQLite API.

## Validation Methods
- **TypeScript typecheck**: `npm run typecheck` (zero errors)
- **Production build**: `npm run build` (Vite production build, zero errors)
- **Regression suite**: `npm test` (412/412 PASSED, 0 FAILED)
- **Browser E2E**: `npx playwright test` (auth session/RTL, executive dashboard viewports, two-tenant isolation)
- **Dependency audit**: `npm audit --audit-level=high` (0 high+ vulnerabilities)

## Impact if Incorrect
- PostgreSQL RLS cannot be verified live → compliance claims unverified for enterprise deployments
- Missing external provider credentials → AI service, document intelligence, and bank-feed features non-functional
- Incorrect assumption about persistence engine → migration path from SQLite to PostgreSQL may require data restructuring
- Missing Arabic RTL support → accessibility violations for GCC Arabic-speaking users

## Status
All assumptions are documented based on repository evidence. Pending items marked for verification in later stages.