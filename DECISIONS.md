# Resolved Engineering Decisions & Assumptions

This document lists the architectural resolutions, data engineering assumptions, and business inquiries compiled during the development of the ESG Ingestion & Review Pipeline.

---

## 1. Resolved Ambiguities & Technical Assumptions

### SAP Fuel Procurement Ingestion
- **German/Technical Column Map**: SAP exports rarely arrive with clean English headings. We implemented a dictionary-mapping translator which canonicalizes all common German columns (`Materialbeleg`, `Buchungsdatum`, `Menge`, `Einheit`, `Werk`, `Materialbezeichnung`, `Betrag`) and technical columns (`MBLNR`, `BUDAT`, `MENGE`, `MEINS`, `WERKS`, `MAKTX`, `DMBTR`) to canonical internal fields during CSV reading.
- **Plant-to-Facility Mapping**: Plant IDs (technical `WERKS` codes like `1000`, `2000`) are mapped to physical sites (e.g. `1000` -> "Munich HQ") via an internal dictionary lookup. Unrecognized codes raise a warning but proceed under a generic facility name.

### Utility (Electricity) Billing Periods
- **Proportional Calendar Month Distribution**: Electricity bills almost never align with calendar months (e.g., a cycle running from April 12 to May 11). To resolve this, the system calculates the daily average usage over the cycle, counts the days belonging to each month, and builds a structured breakdown (e.g. 19 days allocated to April, 11 days allocated to May).
- **Subregional Grid Mapping**: Carbon emissions for electricity depend heavily on where the electricity was consumed. Zip codes (extracted from invoices) are resolved to regional grid mixes (e.g., California's CAMX grid has a cleaner energy mix, so it applies a lower emission factor than Texas' ERCOT grid).

### Corporate Travel API Sync
- **Haversine Distance Resolution**: Flight distances are frequently omitted in travel agency exports, exposing only origin and destination airport codes (e.g., JFK, LAX). The backend uses the **Great Circle Distance Haversine formula** to calculate physical travel distance in kilometers between coordinates of major global hubs.
- **Flight Class Multipliers**: Premium flight categories occupy more physical space on planes, reducing passenger capacity and inflating carbon weight. The system enforces Greenhouse Gas Protocol seat-class multipliers (Economy = 1.0x, Premium = 1.5x, Business = 2.9x, First = 4.0x).

---

## 2. Inquiries for the Product Manager (PM)

If this was a live corporate roadmap, we would align on the following three critical items:

> [!IMPORTANT]
> **1. Multi-Currency Conversions**
> Currently, travel bookings from Concur may contain foreign currencies (e.g., EUR, GBP, INR). Should the backend consume spend metrics to perform spend-based emissions fallback, and if so, do we need to integrate with an exchange rate API to standardize to the Tenant's base currency?

> [!WARNING]
> **2. Plant Master Data Service**
> We currently map SAP `WERKS` plant codes locally using a dictionary structure. Is there a centralized Master Data Service or SAP BAPI endpoint we should query to dynamically resolve and update plant locations and facility names?

> [!CAUTION]
> **3. Meter Overlap Resolution Policy**
> If a facility uploads two utility bills for the same meter number that overlap in date ranges, what should the strict pipeline behavior be? Currently, we flag it as `SUSPICIOUS` and compile a warning, but should we strictly block ingestion (`FAILED`) to prevent double-counting emissions?
