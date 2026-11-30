"""Read the evaluation files written by the training and evaluation scripts in `ml/`.

Every number served by `/models/performance` comes from these files:

* `models/text/metrics.json`      - written by `src.train_text`
* `models/text/evaluation.json`   - written by `src.evaluate` (confusion matrix, ROC, PR)
* `models/baseline/metrics.json`  - written by `src.baseline`
* `models/meme_*/metrics.json`    - written by `src.train_meme` (absent until the meme model is trained)

A file that does not exist yields `None` for its section. Nothing is estimated.
"""
from __future__ import annotations

import datetime as dt
import json
from pathlib import Path
from typing import Any

from ..core.config import get_settings
from .analysis import technique_label
from .inference import meme_engine, text_engine


def _read(path: Path) -> dict[str, Any] | None:
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text())
    except (OSError, json.JSONDecodeError):
        return None


def _mtime(path: Path) -> str | None:
    return dt.datetime.fromtimestamp(path.stat().st_mtime, dt.timezone.utc).isoformat(timespec="seconds") if path.exists() else None


def _per_technique(block: dict[str, Any] | None, baseline: dict[str, Any] | None) -> list[dict[str, Any]]:
    if not block:
        return []
    base = (baseline or {}).get("per_label_f1", {})
    rows = [{"name": n, "label": technique_label(n), "f1": float(f), "support": int(block.get("support", {}).get(n, 0)),
             "baseline_f1": (float(base[n]) if n in base else None)} for n, f in block["per_label_f1"].items()]
    return sorted(rows, key=lambda r: -r["f1"])


def model_performance() -> dict[str, Any]:
    models = get_settings().models_path
    metrics = _read(models / "text" / "metrics.json")
    evaluation = _read(models / "text" / "evaluation.json")
    baseline = _read(models / "baseline" / "metrics.json")
    cross = _read(models / "text" / "cross_domain.json")

    text: dict[str, Any] | None = None
    if metrics:
        t = metrics["test"]
        text = {
            "model": metrics.get("base_model"),
            "evaluated_at": (evaluation or {}).get("evaluated_at") or _mtime(models / "text" / "metrics.json"),
            "dataset": {"name": "Propaganda Techniques Corpus (PTC), SemEval-2020 Task 11", "unit": "sentence",
                        "split": "Articles held out of training", "sizes": metrics.get("sizes"),
                        "test_positive": (evaluation or {}).get("n_positive")},
            "sentence": t["binary"],
            "techniques": {"micro_f1": t["techniques"]["micro_f1"], "macro_f1": t["techniques"]["macro_f1"]},
            "spans": t["spans"],
            "per_technique": _per_technique(t["techniques"], (baseline or {}).get("techniques")),
            "thresholds": metrics.get("thresholds"),
            "confusion_matrix": (evaluation or {}).get("confusion_matrix"),
            "roc": (evaluation or {}).get("roc"),
            "pr": (evaluation or {}).get("pr"),
            "history": [{"epoch": h["epoch"], "train_loss": h["train_loss"], "val_sentence_f1": h["val"]["binary"]["f1"],
                         "val_technique_micro_f1": h["val"]["techniques"]["micro_f1"], "val_span_f1": h["val"]["spans"]["f1"]}
                        for h in metrics.get("history", [])],
        }

    base_out = None
    if baseline:
        base_out = {"model": "TF-IDF + logistic regression", "sentence": baseline["binary"],
                    "techniques": {"micro_f1": baseline["techniques"]["micro_f1"], "macro_f1": baseline["techniques"]["macro_f1"]},
                    "evaluated_at": _mtime(models / "baseline" / "metrics.json")}

    meme: dict[str, Any] = {"available": meme_engine.available(), "binary": _read(models / "meme_binary" / "metrics.json"),
                            "techniques": _read(models / "meme_techniques" / "metrics.json")}
    return {"text": text, "baseline": base_out, "meme": meme, "cross_domain": cross}


def model_information() -> dict[str, Any]:
    return {"text": text_engine.info(), "meme": meme_engine.info()}


def headline_metrics() -> dict[str, Any] | None:
    perf = model_performance()
    if not perf["text"]:
        return None
    t = perf["text"]
    return {"model": t["model"], "sentence_f1": t["sentence"]["f1"], "sentence_precision": t["sentence"]["precision"],
            "sentence_recall": t["sentence"]["recall"], "technique_micro_f1": t["techniques"]["micro_f1"],
            "span_f1": t["spans"]["f1"], "test_sentences": (t["dataset"]["sizes"] or {}).get("test"),
            "baseline_sentence_f1": (perf["baseline"] or {}).get("sentence", {}).get("f1"),
            "evaluated_at": t["evaluated_at"]}
