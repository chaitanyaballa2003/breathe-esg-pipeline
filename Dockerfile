# ==========================================
# Stage 1: Build React Frontend Assets
# ==========================================
FROM node:20-slim AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm install
COPY frontend/ ./
RUN npm run build

# ==========================================
# Stage 2: Serve Unified Backend & Frontend
# ==========================================
FROM python:3.11-slim
ENV PYTHONUNBUFFERED=1
ENV PYTHONDONTWRITEBYTECODE=1

WORKDIR /app/backend

# Install python dependencies
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# Copy backend codebase
COPY backend/ ./

# Copy compiled React build assets into Django static directory
COPY --from=frontend-builder /app/frontend/dist/ /app/backend/static/

# Run migrations, collect/compress static files, and seed mock database
RUN python manage.py makemigrations api --noinput && \
    python manage.py migrate --noinput && \
    python manage.py collectstatic --noinput && \
    python seed.py

EXPOSE 8000

# Run development server (adaptable to Render ports)
CMD ["python", "manage.py", "runserver", "0.0.0.0:8000"]
