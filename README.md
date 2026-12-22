# GCC Business Tax & Compliance Intelligence Platform
## Production Monorepo & Engineering Foundation

The **GCC Business Tax & Compliance Intelligence Platform** is a multi-tenant enterprise SaaS system providing deterministic tax calculation, risk intelligence, compliance scheduling, Digital Tax Twin simulations, and cryptographic evidence graphs across the 6 Gulf Cooperation Council (GCC) member states: **Qatar, UAE, Saudi Arabia, Bahrain, Oman, and Kuwait**.

---

### Monorepo Structure

```
├── apps/
│   ├── web/                     # Next.js / React 19 Enterprise Web Portal
│   ├── mobile/                  # React Native / Expo Mobile App (iOS & Android)
│   ├── api/                     # NestJS / Express REST & OpenAPI Backend (/api/v1)
│   └── ai-service/              # Python / FastAPI RAG & Document Extraction Service
├── packages/
│   ├── types/                   # Shared TypeScript Types & DTOs
│   ├── domain-contracts/        # Rule Pack Interfaces & Tax Engine Contracts
│   ├── api-client/              # Type-Safe API Client SDK
│   ├── config/                  # Environment Configuration & Schema Validation
│   └── ui/                      # Shared UI Component Library
├── services/
│   └── tax-engine/              # Independent Pure TypeScript Deterministic Tax Engine
├── infrastructure/
│   ├── docker/                  # Multi-Stage Dockerfiles & Docker Compose Services
│   ├── terraform/               # Cloud Infrastructure as Code (AWS/Azure GCC Regions)
│   └── kubernetes/              # Helm & K8s Manifests
├── docs/
│   ├── adr/                     # Architecture Decision Records (ADRs 001 - 012)
│   ├── architecture/            # System Blueprints & Domain Specifications
│   └── api/                     # OpenAPI 3.1.0 Specification
└── .github/workflows/           # CI/CD Workflows (Lint, Typecheck, Unit Tests, Security)
```

---

### Quickstart & Local Development

#### Prerequisites
- Node.js >= 22.0.0
- Python >= 3.11
- Docker & Docker Compose

#### 1. Start Local Infrastructure
```bash
docker compose -f infrastructure/docker/docker-compose.yml up -d
```
This spins up:
- **PostgreSQL 16 + pgvector** on port `5432`
- **Redis 7.2** on port `6379`
- **MinIO S3 Vault** on port `9000` (Console on `9001`)
- **OpenSearch 2.13** on port `9200`

#### 2. Run Tests
```bash
npm test
```

#### 3. Start Development Servers
- Web Application: `npm run dev --workspace=@gcc-tax/web` (port 3000)
- API Core: `npm run dev --workspace=@gcc-tax/api` (port 4000)
- AI Service: `cd apps/ai-service && uvicorn main:app --reload --port 8000`
