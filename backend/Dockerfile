# Build from the repository root:  docker build -f backend/Dockerfile -t propaganda-intelligence-api .
FROM python:3.12-slim AS base
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /srv

# CPU build of PyTorch keeps the image small. For a GPU host, install the CUDA build instead.
RUN pip install --index-url https://download.pytorch.org/whl/cpu torch
COPY ml/requirements-inference.txt ml/requirements-inference.txt
COPY backend/requirements.txt backend/requirements.txt
RUN pip install -r ml/requirements-inference.txt -r backend/requirements.txt

COPY ml/src ml/src
COPY backend/app backend/app
COPY database database

# Trained weights are not baked into the image. Mount them at /srv/ml/models (see infrastructure/docker-compose.yml).
RUN useradd --create-home --uid 10001 app && mkdir -p /srv/storage /srv/ml/models && chown -R app:app /srv/storage
USER app
ENV PI_ENVIRONMENT=production PI_ML_DIR=/srv/ml PI_STORAGE_DIR=/srv/storage PYTHONPATH=/srv/backend
WORKDIR /srv/backend
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=4).status == 200 else 1)"
# One worker: each worker holds its own copy of the model in memory. Scale with replicas, and set PI_REDIS_URL so rate limits are shared.
CMD ["sh", "-c", "alembic -c /srv/database/alembic.ini upgrade head && uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1 --proxy-headers"]
