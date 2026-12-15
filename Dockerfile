# Purpose: Multi-stage Dockerfile building the React frontend and running FastAPI on port 8000.
# Current Status: Complete single-container production build.
# Updated: 2026-12-12

# ---- Stage 1: Build React SPA ----
FROM node:20-alpine AS frontend-builder
WORKDIR /build/frontend

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build

# ---- Stage 2: FastAPI Runtime + Static SPA ----
FROM python:3.12-slim AS runtime
WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UPLOADS_DIR=/app/uploads \
    TEMPLATES_DIR=/app/templates \
    ASSETS_DIR=/app/frontend_assets \
    FONTSOURCE_DIR=/app/fontsource \
    FRONTEND_DIST_DIR=/app/frontend_dist \
    HF_HOME=/app/hf_cache \
    WHISPER_MODEL=small \
    WHISPER_COMPUTE_TYPE=int8

COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/app ./app
COPY --from=frontend-builder /build/frontend/dist ./frontend_dist
COPY --from=frontend-builder /build/frontend/public/assets ./frontend_assets
COPY --from=frontend-builder /build/frontend/public/templates ./templates
COPY --from=frontend-builder /build/frontend/node_modules/@fontsource ./fontsource

RUN mkdir -p /app/uploads /app/templates /app/hf_cache

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD python -c "import os, urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{os.getenv(\"PORT\", \"8000\")}/health', timeout=3)" || exit 1

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
