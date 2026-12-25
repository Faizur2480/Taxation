# Company & Legal Entity Management Architecture
## GCC Business Tax & Compliance Intelligence Platform (Segment 05)

---

### 1. Organizational Hierarchy

A multi-tenant corporate client can configure multiple operating companies and multi-jurisdiction legal entities across all six GCC states:

```
[Tenant] (Root Security Boundary)
   │
   └── [Company] (Operating Business Group, e.g. "GCC Regional Enterprise Group")
          │
          ├── [Legal Entity 1: State of Qatar (QA)] ── Law No. 24 of 2018 (CIT 10%, WHT 5%)
          │      ├── Branches: West Bay HQ, Lusail Marina
          │      ├── Tax Registrations: TIN-QA-00018294 (CIT), Form WHT-01 (WHT)
          │      └── Cap Table: 51% Local Qatari / 49% Group Holding
          │
          ├── [Legal Entity 2: United Arab Emirates (AE)] ── Decree-Law No. 47 of 2022 (CIT 9%), VAT 5%
          │      ├── Free Zone: Dubai Internet City (Qualifying Free Zone Person - QFZP 0% CIT)
          │      ├── Branches: DIC Campus, ADGM Abu Dhabi
          │      └── Tax Registrations: TRN-100293847500003 (VAT), CT-AE-819203948 (CIT)
          │
          ├── [Legal Entity 3: Kingdom of Saudi Arabia (SA)] ── ZATCA Zakat / CIT / VAT 15%
          │      ├── Branches: Riyadh Business Gate, Jeddah, Khobar
          │      ├── Tax Registrations: 300182938400003 (VAT Phase 2), Zakat File (1010892341)
          │      └── Dual Tax Profile: 50% Saudi Zakat Base / 50% Foreign Corporate Income Tax (20%)
          │
          ├── [Legal Entity 4: Kingdom of Bahrain (BH)] ── NBR VAT 10%
          │      ├── Branches: Manama Financial Harbour
          │      └── Tax Registrations: 200001928300002 (VAT)
          │
          ├── [Legal Entity 5: Sultanate of Oman (OM)] ── OTA CIT 15%, VAT 5%
          │      ├── Branches: Knowledge Oasis Muscat, Sohar Freezone
          │      └── Tax Registrations: OM-10029384 (VAT)
          │
          └── [Legal Entity 6: State of Kuwait (KW)] ── MoF 15% CIT, 5% Retention
                 ├── Branches: Al Hamra Tower, Shuwaikh Logistics
                 └── Tax Registrations: KW-TAX-FILE-90182 (CIT)
```

---

### 2. Cap Table & Tax Profile Interaction

1. **Saudi Zakat & CIT Partitioning:**
   - Under KSA Income Tax Law (Royal Decree M/1) and Zakat Implementing Regulations, corporate taxable profit is split according to direct and indirect shareholder nationality.
   - For an entity with 50% Saudi shareholding and 50% foreign shareholding:
     $$\text{Zakat Liability} = \text{Zakat Base} \times 2.5778\% \times 50\%$$
     $$\text{CIT Liability} = \text{Adjusted Taxable Profits} \times 20\% \times 50\%$$
2. **UAE Qualifying Free Zone Person (QFZP):**
   - Entities incorporated in designated free zones (e.g. Dubai Internet City, DIFC, ADGM) that maintain adequate economic substance and derive qualifying income are subject to 0% CIT on qualifying activities and 9% CIT on non-qualifying income.

---

### 3. Visual System Standards

- **Obsidian (`#17201C`):** Primary executive surface background.
- **Emerald (`#176B52`):** Primary brand accent, verified status, active filings.
- **Gulf Gold (`#B99655`):** Secondary accent, statutory authorities, key badges.
- **Desert Sand (`#D8C5A5`):** Border highlights, subtle dividers, secondary text.
- **Warm Cloud (`#F6F3ED`):** Primary high-contrast typography and light surfaces.
- **Slate (`#68716C`):** Subdued metadata, secondary labels.
