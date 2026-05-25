# Breathe ESG Ingestion & Review Pipeline

This repository contains the completed **Tech Intern Assignment** for the **Breathe ESG** engineering team. It implements a robust multi-tenant carbon accounting pipeline using **Django REST Framework (Backend)** and **React SPA (Frontend)**.

---

## Deliverables Index

The specific written deliverables requested in the assignment are fully documented in the following root files:

1. **[MODEL.md](MODEL.md)**: Details the Database Schema (with Mermaid Entity-Relationship diagrams), technical modeling rationales, Scope 1/2/3 mapping classifications, and raw payload data recovery patterns.
2. **[DECISIONS.md](DECISIONS.md)**: Documents resolved ambiguities (German SAP columns, California/Texas grid emission mappings, Great Circle flight distance Haversine calculations) and compiles structured questions for the Product Manager (PM).
3. **[TRADEOFFS.md](TRADEOFFS.md)**: Justifies critical engineering compromises (using SQLite for portability, API mock syncs, and UI override constraints) and explains how they are resolved for a production-scale deployment.
4. **[SOURCES.md](SOURCES.md)**: Highlights industry research into real-world formats for SAP material documents, PG&E billing logs, and Concur travel registries, along with edge cases that would break a live pipeline.

---

## Features Implemented

- **Raw Payload Preservation**: Preserves exact, unmodified source payloads (`raw_payload`) for auditing, re-calculating, or re-playing.
- **Proportional Utility Split**: Distributes electricity usage proportionally across billing cycles that span multiple calendar months (e.g., split a bill running April 12 to May 11).
- **Haversine Distance Calculator**: Computes flight distances in kilometers using latitude and longitude coordinates of major IATA global hubs (JFK, LAX, LHR, SFO, ORD) when distance metrics are omitted.
- **Dynamic ESG Normalizations**: Normalizes physical units (liters, gallons, nights, kilometers) directly to Greenhouse Gas Protocol standard Metric Tonnes of CO2 equivalent (tCO2e).
- **Interactive Review Console & Overrides**: Allows analysts to audit rows, override quantities/dates/units, trigger instant recalculations, approve rows (locking them for audit), and view a scrollable chronological **Audit Trail timeline** detailing past changes.

---

## Local Development Guide

### 1. Run the Backend Server
Prerequisites: Python 3.11+.

In a terminal, navigate to the `backend/` directory:
```bash
cd backend
# Create virtual environment if not already initialized
python -m venv venv
# Activate virtual env
# On Windows (PowerShell):
.\venv\Scripts\Activate.ps1
# On Mac/Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Run migrations & seed realistic data
python manage.py migrate
python seed.py

# Launch development server
python manage.py runserver
```
*The backend server will run at `http://127.0.0.1:8000/`.*

### 2. Run the Frontend Dashboard
Prerequisites: Node.js (v18+).

In a second terminal, navigate to the `frontend/` directory:
```bash
cd frontend
# Install packages
npm install
# Start local Vite server
npm run dev
```
*The React SPA will launch at `http://localhost:5173/`.*

---

## Pre-Configured Credentials for Review

The database is pre-seeded with a default organization (`Global Enterprises Inc.`) and realistic Scope 1, 2, and 3 activities. You can log in or review the app using:

- **Auditing Credentials**:
  - **Username**: `analyst`
  - **Password**: `breatheesg2026`
  - **Email**: `analyst@breatheesg.com`
- **Django Admin Interface**:
  - **Url**: `http://127.0.0.1:8000/admin/`
  - **Username**: `admin`
  - **Password**: `breatheesg2026`

---

## GitHub & Deployment Guide

### How to push to your GitHub
1. Create a **New Repository** on your GitHub account (named `breathe-esg-pipeline`). Keep it private or public.
2. In your local project root (`c:\Users\chait\Desktop\breathe-esg-pipeline`), run:
   ```bash
   git init
   git add .
   git commit -m "Initialize Breathe ESG Carbon accounting pipeline prototype"
   git branch -M main
   git remote add origin https://github.com/YOUR_GITHUB_USERNAME/breathe-esg-pipeline.git
   git push -u origin main
   ```

### How to Deploy
The project contains production-ready Docker settings (`Dockerfile` and `docker-compose.yml`). You can deploy in under 2 minutes:

#### Deploy to Railway (Recommended)
1. Sign up for a free account at [Railway.app](https://railway.app/).
2. Click **New Project** -> **Deploy from GitHub repo**.
3. Select your `breathe-esg-pipeline` repository.
4. Railway will automatically detect the Dockerfile configurations, build the containers, and deploy.
5. In your Railway service settings, click **Generate Domain** to get your live **Deployed App URL**.

#### Deploy to Render
1. Sign up for a free account at [Render.com](https://render.com/).
2. Create a new **Web Service** and connect your GitHub repository.
3. Choose **Docker** as the runtime.
4. Render will build the container and provide your live **Deployed URL**.
