# Technical Compromises & Tradeoffs

This document outlines the three intentional design tradeoffs made during the development of the ESG Pipeline, explaining the rationale and how they would be resolved in a scaled, enterprise-level deployment.

---

## 1. Database Selection: SQLite vs. PostgreSQL

- **The Tradeoff**: We opted for **SQLite** as the default relational database in Django instead of deploying a **PostgreSQL** or **MySQL** server.
- **The Rationale**: SQLite is entirely serverless, self-contained, and portable. It allows the assessor or interviewer to pull our codebase and run the migrations immediately, without requiring dockerized DB orchestration or local connection configurations.
- **Production Resolution**: The schema is designed using standard Django ORM constructs (such as `JSONField` and `DecimalField`) which are 100% compatible with PostgreSQL. Transitioning the app to production is as simple as updating the `DATABASES` dictionary in `settings.py` to point to a managed PostgreSQL cluster.

---

## 2. Ingestion Strategy: Local Uploads & Mock Syncs vs. Active APIs

- **The Tradeoff**: Rather than attempting live integrations with SAP BAPIs, Concur OAuth webhooks, or Green Button utility scraper portals, we implemented local CSV uploads and an interactive Mock Sync simulator.
- **The Rationale**: Authenticating with enterprise products (like Concur or SAP ERP) requires corporate sandbox accounts, active developer keys, and complex firewalls. A local-upload and API simulation allows us to fully test and demonstrate complex normalization engines (e.g., Haversine airport distance calculations and proportional monthly bill splits) in a self-contained prototype.
- **Production Resolution**: In a production deployment, the Django endpoints (e.g., `/ingest_file` and `/sync_travel_mock`) would be connected to active background workers (like Celery) which poll the Concur Expense API, consume SAP IDoc message queues, or retrieve utility Green Button payloads via automated SFTP pipes.

---

## 3. Override UI: Constrained Input Modals vs. Freeform JSON Editors

- **The Tradeoff**: When an analyst overrides a value in the Review Console, we restrict their inputs to structural elements (`raw_quantity`, `raw_unit`, `raw_date`) instead of allowing freeform editing of the raw database JSON payload.
- **The Rationale**: Giving users arbitrary write access to the raw payload exposes the database to severe data corruption, invalid constraints, and parsing failures during recalculation. Limiting edits to specific fields guarantees that the recalculation engine processes inputs correctly, ensuring data integrity.
- **Production Resolution**: For advanced data engineers who need to correct complex structural elements (e.g., custom nested travel expense parameters), we can introduce a separate "Data Engineer Console" guarded by elevated IAM roles, exposing a schema-validated JSON Editor that runs draft dry-runs before committing overrides.
