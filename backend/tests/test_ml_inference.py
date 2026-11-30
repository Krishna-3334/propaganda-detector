"""Validation against the real trained model and the real metric files. Skipped when the model is not on disk."""
import json

import pytest

from app.core.config import get_settings
from app.services.inference import text_engine

pytestmark = pytest.mark.skipif(not text_engine.available(), reason="trained text model not found in ml/models/text")

LOADED = "These corrupt elites are destroying our great nation. Either you stand with us or you stand with the enemy!"
NEUTRAL = "The city council will meet on Tuesday to discuss the new bus routes. The agenda is available online."


def test_real_model_flags_loaded_post_and_clears_neutral_post(client, auth):
    a = client.post("/api/v1/analysis/text", json={"text": LOADED}, headers=auth).json()
    b = client.post("/api/v1/analysis/text", json={"text": NEUTRAL}, headers=auth).json()
    assert a["verdict"] == "propaganda" and a["flagged_count"] == 2 and a["confidence"] > 0.9
    assert b["verdict"] == "not_propaganda" and b["flagged_count"] == 0 and b["confidence"] < 0.1
    for sp in a["result"]["spans"]:  # every highlighted fragment is a real slice of the input
        assert LOADED[sp["start"]:sp["end"]] == sp["text"] and sp["text"].strip()
    thr = a["result"]["model"]["thresholds"]["tech"]
    assert all(t["score"] >= thr for t in a["result"]["techniques"])
    assert a["model_name"] == "roberta-base"


def test_api_scores_equal_the_detector_output(client, auth):
    raw, _ = text_engine.predict(LOADED)
    api = client.post("/api/v1/analysis/text", json={"text": LOADED}, headers=auth).json()["result"]
    assert api["confidence"] == pytest.approx(raw["confidence"], abs=1e-6)
    assert [s["confidence"] for s in api["sentences"]] == pytest.approx([s["confidence"] for s in raw["sentences"]], abs=1e-6)


def test_performance_endpoint_matches_files_on_disk(client, auth):
    models = get_settings().models_path
    disk = json.loads((models / "text" / "metrics.json").read_text())["test"]
    api = client.get("/api/v1/models/performance", headers=auth).json()
    assert api["text"]["sentence"] == disk["binary"]
    assert api["text"]["spans"]["f1"] == disk["spans"]["f1"]
    ev = models / "text" / "evaluation.json"
    if ev.exists():
        cm = api["text"]["confusion_matrix"]
        assert cm == json.loads(ev.read_text())["confusion_matrix"]
        assert cm["tp"] / (cm["tp"] + cm["fp"]) == pytest.approx(disk["binary"]["precision"], abs=1e-9)
        assert cm["tp"] / (cm["tp"] + cm["fn"]) == pytest.approx(disk["binary"]["recall"], abs=1e-9)
    assert api["meme"]["available"] is False or api["meme"]["binary"] or api["meme"]["techniques"]


def test_evaluation_report_pdf(client, auth):
    r = client.post("/api/v1/reports/generate", json={"kind": "evaluation"}, headers=auth)
    assert r.status_code == 201 and r.json()["title"] == "Text track evaluation"
    assert client.get(f"/api/v1/reports/{r.json()['id']}/download", headers=auth).content.startswith(b"%PDF")
