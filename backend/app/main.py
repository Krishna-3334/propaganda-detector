"""FastAPI application factory.

Run locally:  uvicorn app.main:app --reload   (from the backend folder)
API docs:     /api/docs
"""
from __future__ import annotations

import logging
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .api.routes import analysis, auth, misc
from .core.config import get_settings
from .core.ratelimit import get_limiter
from .db import models  # noqa: F401  (registers the tables)
from .db.session import Base, engine
from .services.inference import meme_engine, text_engine

log = logging.getLogger("pi")


@asynccontextmanager
async def lifespan(_: FastAPI):
    s = get_settings()
    logging.basicConfig(level=s.log_level, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    s.resolved_secret()  # fail fast in production when no secret is configured
    s.storage_dir.mkdir(parents=True, exist_ok=True)
    if s.environment != "production":
        # Development and tests create tables directly. Production applies the Alembic migrations in /database.
        Base.metadata.create_all(engine)
    log.info("environment=%s database=%s rate_limiter=%s text_model=%s meme_model=%s", s.environment, engine.url.get_backend_name(),
             get_limiter().backend, text_engine.available(), meme_engine.available())
    yield


def create_app() -> FastAPI:
    s = get_settings()
    app = FastAPI(title="Propaganda Intelligence API", version="1.0.0",
                  description="Sentence-level propaganda detection with technique and fragment output. "
                              "Model scores are returned unchanged; rule-based indicators and template explanations are labelled as such.",
                  docs_url="/api/docs", redoc_url=None, openapi_url="/api/openapi.json", lifespan=lifespan)
    app.add_middleware(CORSMiddleware, allow_origins=s.cors_origin_list, allow_credentials=False,
                       allow_methods=["GET", "POST", "PATCH", "DELETE"], allow_headers=["Authorization", "Content-Type"],
                       expose_headers=["Content-Disposition", "Retry-After"])

    @app.middleware("http")
    async def access_log(request: Request, call_next):
        t0 = time.perf_counter()
        try:
            response = await call_next(request)
        except Exception:
            log.exception("unhandled error on %s %s", request.method, request.url.path)
            return JSONResponse(status_code=500, content={"detail": "Something went wrong on the server."})
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "no-referrer"
        log.info("%s %s -> %s in %dms", request.method, request.url.path, response.status_code, (time.perf_counter() - t0) * 1000)
        return response

    prefix = "/api/v1"
    app.include_router(auth.router, prefix=prefix)
    app.include_router(analysis.router, prefix=prefix)
    app.include_router(misc.models_router, prefix=prefix)
    app.include_router(misc.reports_router, prefix=prefix)
    app.include_router(misc.dashboard_router, prefix=prefix)

    @app.get("/api/health", tags=["health"])
    def health() -> dict:
        return {"status": "ok", "environment": s.environment, "text_model": text_engine.available(), "meme_model": meme_engine.available()}

    return app


app = create_app()
