"""Extra evaluation artefacts for the trained text model.

`train_text.py` already writes precision / recall / F1 to `metrics.json`. This
script re-runs the saved model on the same held-out test articles and adds what
that file does not contain: the sentence-level confusion matrix, the ROC curve
and its AUC, and the precision-recall curve. Nothing is retrained.

    cd ml && python -m src.evaluate --ptc_dir data/datasets --model_dir models/text

Output: `<model_dir>/evaluation.json`
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os

import numpy as np
import torch
from sklearn.metrics import average_precision_score, confusion_matrix, precision_recall_curve, roc_auc_score, roc_curve
from torch.utils.data import DataLoader

from .model import PropagandaModel
from .ptc_data import load_ptc
from .train_text import SentenceDataset, make_collate, predict


def _thin(xs, ys, thr, n=120):
    """Keep at most n evenly spaced curve points so the JSON stays small."""
    idx = np.unique(np.linspace(0, len(xs) - 1, min(n, len(xs))).astype(int))
    return [{"x": float(xs[i]), "y": float(ys[i]), "threshold": (None if thr is None or i >= len(thr) or not np.isfinite(thr[i]) else float(thr[i]))} for i in idx]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ptc_dir", required=True)
    ap.add_argument("--model_dir", default="models/text")
    ap.add_argument("--seed", type=int, default=13, help="must match the seed used for training, so the split is identical")
    ap.add_argument("--batch_size", type=int, default=32)
    a = ap.parse_args()

    device = torch.device("cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu")
    model, tok, meta = PropagandaModel.load(a.model_dir, device)
    _, _, test = load_ptc(a.ptc_dir, seed=a.seed)
    loader = DataLoader(SentenceDataset(test, tok, meta.get("max_len", 160)), batch_size=a.batch_size,
                        collate_fn=make_collate(tok.pad_token_id or 0))
    pred = predict(model, loader, device, amp=False)

    y = np.array([test[i].binary for i in pred["idx"]])
    prob = pred["binary"]
    thr = meta["thresholds"]["binary"]
    tn, fp, fn, tp = confusion_matrix(y, prob >= thr, labels=[0, 1]).ravel()
    fpr, tpr, roc_thr = roc_curve(y, prob)
    prec, rec, pr_thr = precision_recall_curve(y, prob)

    out = {
        "evaluated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "split": "test (articles held out of training)",
        "n_sentences": int(len(y)),
        "n_positive": int(y.sum()),
        "threshold": float(thr),
        "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
        "roc": {"auc": float(roc_auc_score(y, prob)), "points": _thin(fpr, tpr, roc_thr)},
        "pr": {"average_precision": float(average_precision_score(y, prob)), "points": _thin(rec, prec, pr_thr)},
    }
    with open(os.path.join(a.model_dir, "evaluation.json"), "w") as f:
        json.dump(out, f, indent=2)
    print(json.dumps({k: out[k] for k in ("n_sentences", "n_positive", "threshold", "confusion_matrix")}, indent=2))
    print("ROC AUC %.4f   average precision %.4f" % (out["roc"]["auc"], out["pr"]["average_precision"]))


if __name__ == "__main__":
    main()
