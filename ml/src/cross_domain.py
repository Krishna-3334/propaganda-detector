"""Shift test: a detector trained on news (PTC) evaluated on meme text (SemEval-2024 Task 4).

PTC carries no publication dates, so a chronological split is not possible on it.
This test measures the same risk the review identified (scores falling on data
unlike the training data) by changing the domain instead of the period.

    python -m src.cross_domain --model_dir models/text --json data/semeval2024/subtask2b/val.json
"""
from __future__ import annotations

import argparse
import json
import os

import numpy as np

from .infer import Detector
from .meme_data import load_meme_json
from .metrics import best_threshold, binary_report


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model_dir", default="models/text")
    ap.add_argument("--json", required=True, nargs="+", help="SemEval-2024 json file(s) with meme text")
    ap.add_argument("--keep_case", action="store_true", help="do not convert ALL-CAPS lines to sentence case")
    a = ap.parse_args()
    det = Detector(a.model_dir)
    items = [it for j in a.json for it in load_meme_json(j)]
    items = [it for it in items if it["binary"] is not None and it["text"].strip()]
    y = np.array([it["binary"] for it in items])
    # Meme captions are mostly ALL CAPS, which a cased news model has rarely seen;
    # they are put in sentence case first so the test measures domain, not casing.
    def lines(t):
        ls = [l.strip() for l in t.replace("\\n", "\n").split("\n") if l.strip()] or [t]
        return [l.capitalize() if l.isupper() and not a.keep_case else l for l in ls]
    # a meme is scored by its most propagandistic line
    prob = np.array([max((r["confidence"] for r in det.predict_sentences(lines(it["text"]))), default=0.0) for it in items])
    res = {
        "n": len(items), "positive_share": float(y.mean()),
        "news_threshold": binary_report(y, prob >= det.thr["binary"]),
        "oracle_threshold": binary_report(y, prob >= best_threshold(y, prob)),
        "majority_class_f1": binary_report(y, np.ones_like(y))["f1"],
    }
    with open(os.path.join(a.model_dir, "cross_domain.json"), "w") as f:
        json.dump(res, f, indent=2)
    print(json.dumps(res, indent=2))


if __name__ == "__main__":
    main()
