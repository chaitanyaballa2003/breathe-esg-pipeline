# Database Data Model Documentation

This document explains the data model designed for the **Breathe ESG Ingestion and Review Pipeline**, detailing the schema definitions, relational architecture, multi-tenancy layout, and audit trail design.

---

## Relational Architecture

The data model is engineered to support clean multi-tenancy, transparent emission normalizations, validation tracking, and a comprehensive chronological change log.

```mermaid
erDiagram
    ORGANIZATION ||--o{ DATA_SOURCE : owns
    ORGANIZATION ||--o{ ACTIVITY_DATA : has
    DATA_SOURCE ||--o{ ACTIVITY_DATA : provides
    USER ||--o{ ACTIVITY_DATA : approves
    ACTIVITY_DATA ||--o{ AUDIT_LOG : tracks
    USER ||--o{ AUDIT_LOG : generates

    ORGANIZATION {
        uuid id PK
        string name
        datetime created_at
    }

    DATA_SOURCE {
        uuid id PK
        uuid organization_id FK
        string source_type "SAP | UTILITY | TRAVEL"
        string name
        string status "ACTIVE | INACTIVE"
        datetime created_at
    }

    ACTIVITY_DATA {
        uuid id PK
        uuid organization_id FK
        uuid data_source_id FK
        string status "PENDING | APPROVED | REJECTED | SUSPICIOUS"
        string scope "SCOPE_1 | SCOPE_2 | SCOPE_3"
        string category
        json raw_payload
        string raw_quantity
        string raw_unit
        string raw_date
        decimal normalized_quantity_co2e
        decimal emission_factor_used
        json validation_errors
        uuid approved_by_id FK
        datetime approved_at
        boolean is_locked
        datetime created_at
        datetime updated_at
    }

    AUDIT_LOG {
        uuid id PK
        uuid activity_data_id FK
        uuid user_id FK
        string action "CREATE | UPDATE | APPROVE | REJECT"
        json old_values
        json new_values
        datetime timestamp
    }
```

---

## Component Schema Specifications

### 1. `Organization`
Ensures strict multi-tenant boundary containment.
- `id` (UUID, Primary Key): Non-sequential identifier to isolate data.
- `name` (String): Tenant business title (e.g. "Global Enterprises Inc.").
- `created_at` (DateTime): Operational timestamp.

### 2. `DataSource`
Defines connection conduits for incoming records.
- `id` (UUID, Primary Key).
- `organization` (ForeignKey -> Organization): Direct owner.
- `source_type` (Enum String): Restricts connections to `SAP`, `UTILITY`, or `TRAVEL`.
- `name` (String): User-friendly title (e.g., "PG&E Electric Portal").
- `status` (Enum String): Active or Inactive.

### 3. `ActivityData`
The primary operational record. It maps both raw inputs and normalized carbon values.
- `id` (UUID, Primary Key).
- `organization` (ForeignKey -> Organization): Multi-tenant boundary.
- `data_source` (ForeignKey -> DataSource): Connection reference.
- `status` (Enum String): State of the row (`PENDING`, `APPROVED`, `REJECTED`, `SUSPICIOUS`).
- `scope` (Enum String): ESG standard classification:
  - **Scope 1**: Direct emissions (SAP fuel procurement).
  - **Scope 2**: Indirect emissions (Utility purchased electricity).
  - **Scope 3**: Value chain emissions (Concur business travel).
- `category` (String): Specific activity class (e.g., "Stationary Combustion").
- `raw_payload` (JSON): **Critical design pattern**. Stores the complete, raw, unmodified input row.
- `raw_quantity` (String): Unparsed quantity.
- `raw_unit` (String): Unparsed units.
- `raw_date` (String): Unparsed date information.
- `normalized_quantity_co2e` (Decimal): Final carbon count in Metric Tonnes of CO2 equivalent (tCO2e).
- `emission_factor_used` (Decimal): Standard carbon factor applied during calculations.
- `validation_errors` (JSON List): Storage for all automated checks and warning logs.
- `is_locked` (Boolean): Once `APPROVED`, this flips to `True`, locking modifications.

### 4. `AuditLog`
Implements the strict audit trail requirement.
- `id` (UUID, Primary Key).
- `activity_data` (ForeignKey -> ActivityData): Record audited.
- `user` (ForeignKey -> User): User who executed the state change.
- `action` (Enum String): Action category (`CREATE`, `UPDATE`, `APPROVE`, `REJECT`).
- `old_values` (JSON): Snapshot of values *prior* to override or approval.
- `new_values` (JSON): Snapshot of values *post* override or approval.
- `timestamp` (DateTime).

---

## Design Choices & Rationale

> [!NOTE]
> **Why preserve the Raw JSON Payload (`raw_payload`)?**
> A primary challenge in data pipelines is **re-auditing**. If a carbon emission factor is updated by the Greenhouse Gas Protocol next year, recalculations must be run on the original data. By preserving the raw payload completely unaltered, we can replay the ingestion logic at any time with updated factors, without having to re-upload files.

> [!TIP]
> **Audit Trail Integrity via Delta JSON Snapshots**
> Instead of simple text logs, the `AuditLog` model captures structured `old_values` and `new_values` json objects. The frontend reads these deltas, enabling it to render rich comparisons (e.g., "Quantity changed from 12500 to 11000") dynamically in the audit console.
