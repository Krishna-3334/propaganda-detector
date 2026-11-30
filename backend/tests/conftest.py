"""Test setup: an isolated SQLite database and storage folder per test session."""
from __future__ import annotations

import os
import tempfile

_tmp = tempfile.mkdtemp(prefix="pi-test-")
os.environ.update({
    "PI_ENVIRONMENT": "test",
    "PI_DATABASE_URL": f"sqlite:///{_tmp}/test.db",
    "PI_STORAGE_DIR": f"{_tmp}/storage",
    "PI_RATE_LIMIT_AUTH_PER_MINUTE": "1000",
    "PI_RATE_LIMIT_ANALYSIS_PER_MINUTE": "1000",
    "PI_REDIS_URL": "",
})

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.core.ratelimit import get_limiter  # noqa: E402
from app.db.session import Base, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.services.inference import meme_engine, text_engine  # noqa: E402

PASSWORD = "correct-horse-battery"


class FakeDetector:
    """Stands in for the trained model in API tests. Deterministic: flags sentences containing 'enemy'."""
    device = "cpu"

    def predict(self, text):
        from src.infer import split_sentences

        sents = []
        for start, s in split_sentences(text):
            hit = "enemy" in s.lower()
            i = s.lower().find("enemy")
            sents.append({"sentence": s, "start": start, "propaganda": hit, "confidence": 0.9 if hit else 0.02,
                          "techniques": [{"name": "Loaded_Language", "score": 0.8}] if hit else [],
                          "spans": [(start + i, start + i + 5)] if hit else []})
        return {"propaganda": any(s["propaganda"] for s in sents), "confidence": max((s["confidence"] for s in sents), default=0.0), "sentences": sents}


@pytest.fixture()
def client():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    get_limiter().reset()
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def fake_model(monkeypatch):
    from app.services import inference

    inference._ensure_ml_on_path()
    monkeypatch.setattr(text_engine, "_detector", FakeDetector())
    monkeypatch.setattr(text_engine, "available", lambda: True)
    monkeypatch.setattr(text_engine, "info", lambda: {"key": "text", "available": True, "name": "fake-model", "version": "fake-1",
                                                      "thresholds": {"binary": 0.1, "tech": 0.65, "span": 0.5}, "max_len": 160,
                                                      "techniques": ["Loaded_Language"], "device": "cpu"})
    monkeypatch.setattr(meme_engine, "available", lambda: False)


def register(client, email="analyst@example.org", name="Test Analyst"):
    r = client.post("/api/v1/auth/register", json={"email": email, "full_name": name, "password": PASSWORD})
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture()
def auth(client):
    return register(client)
