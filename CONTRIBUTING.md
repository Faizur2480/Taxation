# Contributing Guidelines & Engineering Standards

### 1. Code Standards
- **Language:** TypeScript 5.x with `strict: true`. Python 3.11 for AI services with Pydantic typing.
- **Style:** ESLint + Prettier. Run `npm run lint` before committing.
- **Commit Format:** Conventional Commits (`feat:`, `fix:`, `refactor:`, `docs:`, `chore:`).

### 2. Tax Engine Rule Pack Invariant
- Tax calculations **MUST NEVER** rely on LLMs or probabilistic outputs.
- Any rule change must include matching test vectors referencing the statutory article from the relevant Official Gazette (Umm Al-Qura, Kuwait Al-Yawm, etc.).

### 3. Testing
- All rule pack changes must maintain 100% test pass rates in `services/tax-engine/src/__tests__/`.
