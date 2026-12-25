# Security Policy & Multi-Tenant Data Protection
## GCC Business Tax & Compliance Intelligence Platform

### 1. Data Sovereignty & Regional Compliance
The platform complies strictly with GCC data protection mandates:
- **Kingdom of Saudi Arabia:** Personal Data Protection Law (PDPL) & National Cybersecurity Authority (NCA) ECC-1:2018 controls.
- **United Arab Emirates:** Federal Decree-Law No. 45 of 2021 on Personal Data Protection.
- **State of Qatar:** Law No. 13 of 2016 on Personal Data Privacy Protection (PDPPL).

### 2. Multi-Tenant Isolation
- **Row-Level Security (RLS):** All database tables are scoped by `tenant_id`.
- **Ethical Walls:** Advisory firm consultants can only access explicitly assigned client tenants.
- **Cryptographic Evidence Hashing:** All uploaded documents are hashed with SHA-256 upon ingestion. Modification of evidence invalidates the audit node.

### 3. Secrets & API Keys
- Never commit `.env` or secrets to version control.
- In production, secrets are injected via AWS Secrets Manager / Azure Key Vault or Kubernetes Secret objects.
