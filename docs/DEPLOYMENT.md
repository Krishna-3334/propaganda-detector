# Deployment

> **Status.** The local run below was exercised end to end. The Docker stack was written but **not built
> or run**, because the development machine had no Docker, PostgreSQL or Redis. Treat the first container
> deployment as a verification step, and check the list at the end.

## Local development

See the root [README](../README.md). In short: one Python virtual environment, `uvicorn` for the API,
`npm run dev` for the web app. The API uses SQLite (`backend/data/app.db`) and creates its tables on
start-up.

## Configuration

All settings are environment variables with the prefix `PI_`, or lines in `backend/.env`
(`backend/.env.example` lists them).

| Variable | Default | Notes |
|---|---|---|
| `PI_ENVIRONMENT` | `development` | `production` requires `PI_SECRET_KEY` and does not auto-create tables |
| `PI_SECRET_KEY` | none | Signs access tokens. Required in production. In development one is generated and kept in the storage folder |
| `PI_DATABASE_URL` | SQLite file | `postgresql+psycopg://user:password@host:5432/dbname` |
| `PI_REDIS_URL` | none | Enables rate limits shared across workers. Without it, counters are per process |
| `PI_CORS_ORIGINS` | `http://localhost:5173` | Comma-separated origins of the web app |
| `PI_ML_DIR` | `<repo>/ml` | Folder containing `src/` and `models/` |
| `PI_INFERENCE_DEVICE` | auto | `cuda`, `mps` or `cpu` |
| `PI_STORAGE_DIR` | `backend/data/storage` | Generated reports and uploaded images |
| `PI_ACCESS_TOKEN_MINUTES` | `720` | Token lifetime |
| `PI_RATE_LIMIT_AUTH_PER_MINUTE` / `PI_RATE_LIMIT_ANALYSIS_PER_MINUTE` | `10` / `30` | Per client address |

No secret has a shipped default. Generate one with
`python -c "import secrets; print(secrets.token_urlsafe(48))"`.

## Docker Compose

    cp infrastructure/.env.example infrastructure/.env      # set POSTGRES_PASSWORD and PI_SECRET_KEY
    docker compose -f infrastructure/docker-compose.yml --env-file infrastructure/.env up -d --build

Services: `db` (PostgreSQL 16), `redis` (Redis 7), `backend` (FastAPI, applies migrations on start),
`frontend` (nginx serving the built app and proxying `/api`). The web app is published on port 8080.

The trained weights are **not** baked into the image. Compose mounts `ml/models` read-only into the
backend container, so the folder must contain `text/` on the host that runs the stack.

The backend image installs the CPU build of PyTorch. On a GPU host, change the install line in
`backend/Dockerfile` to the CUDA build, set `PI_INFERENCE_DEVICE=cuda` and give the container GPU access.

## Before going live

1. Build and start the stack; confirm `GET /api/health` reports `"text_model": true`.
2. Register an account, run one text analysis, generate one report. This exercises PostgreSQL (including the JSON column), Redis and the storage volume, none of which were tested during development.
3. Put TLS in front of nginx (a reverse proxy or load balancer). The stack serves plain HTTP.
4. Back up the `pgdata` and `storage` volumes.
5. Decide whether open registration is acceptable. Anyone who can reach the site can create an account.

## Running the tests

    cd backend  && ../.venv/bin/python -m pytest
    cd frontend && npm test

End-to-end tests drive a real browser against the running app and the trained model, and they create
accounts and investigations. Point the API at a throwaway database first:

    cd backend && PI_DATABASE_URL=sqlite:////tmp/pi-e2e.db PI_STORAGE_DIR=/tmp/pi-e2e-storage \
        PI_RATE_LIMIT_AUTH_PER_MINUTE=500 PI_RATE_LIMIT_ANALYSIS_PER_MINUTE=500 ../.venv/bin/uvicorn app.main:app --port 8000
    cd frontend && npx playwright install chromium && npm run e2e

They also save full-page screenshots of every screen at 1440, 1280, 768 and 390 px under
`frontend/test-results/screens/`.
