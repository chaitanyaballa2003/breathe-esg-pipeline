# Real-World ESG Data Sources Research

This document details the real-world formatting research conducted for SAP procurement document reports, utility billing exports, and Concur travel files, highlighting potential pipeline breaking points.

---

## 1. SAP Material & Fuel Procurement Exports

### Real-World Research & Structure
In SAP ERP, fuel purchases are recorded as **Material Documents** (contained within table structures like `MSEG` and `BSEG`). When sustainability leads pull data, they run queries via transactions like `MB51` (Material Doc List) or `FBL3N` (General Ledger Accounts) and export them as CSV flat-files.

These reports typically contain technical or German dialect column headers:

| SAP Tech Field | German Column Header | Meaning | Sample Value |
| :--- | :--- | :--- | :--- |
| `MBLNR` | `Materialbeleg` | Material Document Number | `5001048201` |
| `BUDAT` | `Buchungsdatum` | Posting Date (usually `YYYYMMDD` or `DD.MM.YYYY`) | `10.04.2026` |
| `MATNR` | `Material` | Material Number | `MAT-D100` |
| `MAKTX` | `Materialbezeichnung` | Material Description | `DIESEL FUEL FOR FORKLIFTS` |
| `MENGE` | `Menge` | Quantity | `12500` |
| `MEINS` | `Einheit` | Base Unit of Measure (`L`, `LTR`, `GAL`, `KG`) | `L` |
| `WERKS` | `Werk` | Plant Code | `1000` |
| `DMBTR` | `Betrag` | Amount in Local Currency | `18750.00` |

### Pipeline Breaking Points (Real Deployment)
- **Fuzzy Fuel Mapping**: If a purchasing agent enters a description like "FUEL FOR GEN" without mentioning the keyword "DIESEL" or "HEATING OIL", the parser defaults to a generic factor.
- **Resolution**: In production, we would deploy a lightweight machine learning text classifier (or TF-IDF matching) to categorize descriptions based on historical material numbers (`MATNR`).

---

## 2. Utility Electricity Bills (Green Button Portal CSV)

### Real-World Research & Structure
Electricity providers (like PG&E, National Grid, or Southern California Edison) support "Green Button" data downloads. Facilities managers pull these invoices as monthly CSV sheets containing consolidated meter index statistics.

Standard billing parameters include:
- `Account Number`: Unique utility account identifier.
- `Meter Number`: Physical meter serial number (to match consumption to facility meters).
- `Service Start Date` & `Service End Date`: Active billing range.
- `Usage (kWh)`: Consumed electricity.
- `Zip Code`: Customer location, used to determine the eGRID subregion grid mix.
- `Tariff Code`: Operational rate structure (e.g. Commercial Time-Of-Use rate `E-19`).

### Pipeline Breaking Points (Real Deployment)
- **Estimated vs. Actual Invoices**: Utilities frequently generate "Estimated" bills during bad weather or lockouts, adjusting them in subsequent cycles. This creates overlapping periods or negative "correction" bills.
- **Resolution**: The pipeline must implement meter-state index tracking. Instead of raw billing logs, it should calculate emissions by subtracting sequential, verified physical meter readings.

---

## 3. Corporate Travel (Concur/Navan API Payloads)

### Real-World Research & Structure
Corporate travel platforms (like SAP Concur or Navan) expose flights, hotel stays, and car rentals via REST API connections. When a travel expense is filed, Concur generates a transaction containing booking information.

Typical fields include:
- `Trip ID`: Unique reservation identifier.
- `Expense Category`: "Air Travel", "Hotel Stay", "Car Rental".
- `Origin` & `Destination`: IATA Airport Codes (e.g. `JFK`, `LAX`).
- `Cabin Class`: Seating class (`Economy`, `Business`, `First`).
- `Hotel Nights`: Total nights spent.
- `Amount` & `Currency`: Expense value.

### Pipeline Breaking Points (Real Deployment)
- **Multi-Leg Flight Complexity**: A traveler flying from New York to Mumbai might fly `JFK -> LHR -> BOM`. Concur frequently bundles this into a single row representing the final destination (`JFK -> BOM`), which alters Great Circle distance calculations.
- **Resolution**: In production, we would integrate with active flight tracker APIs (like FlightAware) using the ticket number to unpack the exact segments, layovers, and aircraft configurations.
