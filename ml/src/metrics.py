"""Evaluation helpers."""
from __future__ import annotations

import numpy as np
from sklearn.metrics import f1_score, precision_recall_fscore_support


def best_threshold(y_true, prob, grid=None):
    """Threshold that maximises F1 on the validation set."""
    grid = grid if grid is not None else np.arange(0.1, 0.91, 0.05)
    scores = [f1_score(y_true, prob >= t, zero_division=0) for t in grid]
    return float(grid[int(np.argmax(scores))])


def binary_report(y_true, pred):
    p, r, f, _ = precision_recall_fscore_support(y_true, pred, average="binary", zero_division=0)
    return {"precision": float(p), "recall": float(r), "f1": float(f),
            "accuracy": float((np.asarray(y_true) == np.asarray(pred)).mean())}


def multilabel_report(y_true, pred, names):
    per = f1_score(y_true, pred, average=None, zero_division=0)
    return {
        "micro_f1": float(f1_score(y_true, pred, average="micro", zero_division=0)),
        "macro_f1": float(f1_score(y_true, pred, average="macro", zero_division=0)),
        "per_label_f1": {n: float(v) for n, v in zip(names, per)},
        "support": {n: int(v) for n, v in zip(names, np.asarray(y_true).sum(0))},
    }


def span_prf(gold, pred):
    """Character-overlap precision / recall / F1 with partial credit.

    Same idea as the PTC span-identification measure: every predicted span is
    credited with the fraction of its length that overlaps gold, and every gold
    span with the fraction of its length that was found.
    `gold` and `pred` are lists (one entry per sentence) of merged (begin, end) lists.
    """
    p_sum = r_sum = 0.0
    n_pred = n_gold = 0
    for g, p in zip(gold, pred):
        n_pred += len(p)
        n_gold += len(g)
        for (pb, pe) in p:
            ov = sum(max(0, min(pe, ge) - max(pb, gb)) for gb, ge in g)
            p_sum += ov / max(1, pe - pb)
        for (gb, ge) in g:
            ov = sum(max(0, min(pe, ge) - max(pb, gb)) for pb, pe in p)
            r_sum += ov / max(1, ge - gb)
    prec = p_sum / n_pred if n_pred else 0.0
    rec = r_sum / n_gold if n_gold else 0.0
    f1 = 2 * prec * rec / (prec + rec) if prec + rec else 0.0
    return {"precision": prec, "recall": rec, "f1": f1}
