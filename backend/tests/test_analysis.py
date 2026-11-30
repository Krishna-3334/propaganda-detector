import io

from PIL import Image

from conftest import register

LOADED = "They are the enemy of the people. The council meets on Tuesday."


def _png():
    buf = io.BytesIO()
    Image.new("RGB", (32, 32), (10, 20, 30)).save(buf, "PNG")
    return buf.getvalue()


def test_text_analysis_is_stored_and_shaped(client, auth, fake_model):
    r = client.post("/api/v1/analysis/text", json={"text": LOADED, "source_type": "post"}, headers=auth)
    assert r.status_code == 201, r.text
    d = r.json()
    res = d["result"]
    assert d["reference"] == "INV-0001" and d["verdict"] == "propaganda" and d["flagged_count"] == 1 and d["sentence_count"] == 2
    assert res["spans"][0]["text"] == "enemy" and LOADED[res["spans"][0]["start"]:res["spans"][0]["end"]] == "enemy"
    assert res["techniques"][0]["label"] == "Loaded language" and res["techniques"][0]["sentences"] == [0]
    # descriptive layers are labelled so they cannot be mistaken for model output
    assert res["indicators"]["source"] == "rule_based" and res["explanation"]["source"] == "template"
    assert client.get(f"/api/v1/analysis/{d['id']}", headers=auth).json()["result"] == res


def test_text_validation(client, auth, fake_model):
    assert client.post("/api/v1/analysis/text", json={"text": "   "}, headers=auth).status_code == 422
    assert client.post("/api/v1/analysis/text", json={"text": "x" * 20001}, headers=auth).status_code == 413


def test_text_model_unavailable_returns_503(client, auth, monkeypatch):
    from app.services.inference import text_engine

    monkeypatch.setattr(text_engine, "_detector", None)
    monkeypatch.setattr(text_engine, "available", lambda: False)
    r = client.post("/api/v1/analysis/text", json={"text": "Hello there."}, headers=auth)
    assert r.status_code == 503 and r.json()["detail"]["code"] == "model_unavailable"
    assert client.get("/api/v1/analysis/history", headers=auth).json()["total"] == 0  # nothing invented, nothing stored


def test_history_search_filter_sort_paginate(client, auth, fake_model):
    for t in ["The enemy is here.", "Buses run on Tuesday.", "Every enemy must go.", "Agenda is online."]:
        client.post("/api/v1/analysis/text", json={"text": t}, headers=auth)
    h = client.get("/api/v1/analysis/history", headers=auth).json()
    assert h["total"] == 4 and [i["reference"] for i in h["items"]][0] == "INV-0004"
    assert client.get("/api/v1/analysis/history?verdict=propaganda", headers=auth).json()["total"] == 2
    assert client.get("/api/v1/analysis/history?q=tuesday", headers=auth).json()["total"] == 1
    assert client.get("/api/v1/analysis/history?q=INV-0003", headers=auth).json()["items"][0]["id"] == 3
    p = client.get("/api/v1/analysis/history?page=2&page_size=3&sort=oldest", headers=auth).json()
    assert p["pages"] == 2 and [i["id"] for i in p["items"]] == [4]
    asc = client.get("/api/v1/analysis/history?sort=confidence_asc", headers=auth).json()["items"]
    assert asc[0]["confidence"] <= asc[-1]["confidence"]


def test_records_are_private_and_deletable(client, auth, fake_model):
    aid = client.post("/api/v1/analysis/text", json={"text": LOADED}, headers=auth).json()["id"]
    other = register(client, "other@example.org", "Other")
    assert client.get(f"/api/v1/analysis/{aid}", headers=other).status_code == 404
    assert client.delete(f"/api/v1/analysis/{aid}", headers=other).status_code == 404
    assert client.delete(f"/api/v1/analysis/{aid}", headers=auth).status_code == 204
    assert client.get(f"/api/v1/analysis/{aid}", headers=auth).status_code == 404


def test_meme_upload_validation_and_unavailable_state(client, auth, fake_model):
    bad = client.post("/api/v1/analysis/meme", files={"image": ("x.png", b"not an image", "image/png")}, data={"caption": "hi"}, headers=auth)
    assert bad.status_code == 415
    gif = io.BytesIO(); Image.new("RGB", (8, 8)).save(gif, "GIF")
    assert client.post("/api/v1/analysis/meme", files={"image": ("x.png", gif.getvalue(), "image/png")}, headers=auth).status_code == 415
    ok = client.post("/api/v1/analysis/meme", files={"image": ("m.png", _png(), "image/png")}, data={"caption": "hi"}, headers=auth)
    assert ok.status_code == 503 and ok.json()["detail"]["code"] == "model_unavailable"  # no meme model: no prediction is made up
    assert client.get("/api/v1/analysis/history", headers=auth).json()["total"] == 0


def test_reports_generate_list_download_delete(client, auth, fake_model):
    aid = client.post("/api/v1/analysis/text", json={"text": LOADED}, headers=auth).json()["id"]
    r = client.post("/api/v1/reports/generate", json={"kind": "investigation", "analysis_id": aid}, headers=auth)
    assert r.status_code == 201, r.text
    rep = r.json()
    assert rep["title"] == "Investigation INV-0001" and rep["size_bytes"] > 1000
    dl = client.get(f"/api/v1/reports/{rep['id']}/download", headers=auth)
    assert dl.status_code == 200 and dl.content.startswith(b"%PDF") and "INV-0001.pdf" in dl.headers["content-disposition"]
    other = register(client, "other@example.org", "Other")
    assert client.get(f"/api/v1/reports/{rep['id']}/download", headers=other).status_code == 404
    assert client.post("/api/v1/reports/generate", json={"kind": "investigation", "analysis_id": 999}, headers=auth).status_code == 404
    assert len(client.get("/api/v1/reports", headers=auth).json()) == 1
    assert client.delete(f"/api/v1/reports/{rep['id']}", headers=auth).status_code == 204
    assert client.get("/api/v1/reports", headers=auth).json() == []


def test_dashboard_overview_counts(client, auth, fake_model):
    for t in ["The enemy is here.", "Buses run on Tuesday."]:
        client.post("/api/v1/analysis/text", json={"text": t}, headers=auth)
    o = client.get("/api/v1/dashboard/overview", headers=auth).json()
    assert o["counts"] == {"analyses": 2, "flagged": 1, "clear": 1, "reports": 0}
    assert len(o["activity"]) == 14 and o["activity"][-1]["total"] == 2 and o["latest"]["reference"] == "INV-0002"
    assert o["technique_frequency"] == [{"label": "Loaded language", "count": 1}]
