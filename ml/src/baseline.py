"""Lexical baseline: TF-IDF (word 1-2 grams) + logistic regression.

The review found that strong lexical baselines sit close to transformers on
some datasets, so the transformer has to be reported against this number.

    python -m src.baseline --ptc_dir data/datasets --out models/baseline
"""
from __future__ import annotations

import argparse
import json
import os

import joblib
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.multiclass import OneVsRestClassifier

from .metrics import best_threshold, binary_report, multilabel_report
from .ptc_data import TECHNIQUES, load_ptc


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ptc_dir", required=True)
    ap.add_argument("--out", default="models/baseline")
    ap.add_argument("--seed", type=int, default=13)
    a = ap.parse_args()

    train, val, test = load_ptc(a.ptc_dir, seed=a.seed)
    vec = TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True, lowercase=True)
    Xtr = vec.fit_transform([s.text for s in train])
    Xva, Xte = vec.transform([s.text for s in val]), vec.transform([s.text for s in test])
    ytr, yva, yte = (np.array([s.binary for s in d]) for d in (train, val, test))

    clf = LogisticRegression(max_iter=2000, class_weight="balanced", C=4.0)
    clf.fit(Xtr, ytr)
    thr = best_threshold(yva, clf.predict_proba(Xva)[:, 1])
    res = {"binary": binary_report(yte, clf.predict_proba(Xte)[:, 1] >= thr), "threshold": thr}

    Ttr, Tte = (np.array([s.techniques for s in d]) for d in (train, test))
    keep = Ttr.sum(0) > 0                       # one-vs-rest cannot fit a label with no positives
    tclf = OneVsRestClassifier(LogisticRegression(max_iter=2000, class_weight="balanced", C=4.0))
    tclf.fit(Xtr, Ttr[:, keep])
    pred = np.zeros_like(Tte)
    pred[:, keep] = tclf.predict(Xte)
    res["techniques"] = multilabel_report(Tte, pred, TECHNIQUES)
    res["sizes"] = {"train": len(train), "val": len(val), "test": len(test)}

    os.makedirs(a.out, exist_ok=True)
    joblib.dump({"vec": vec, "clf": clf, "thr": thr}, os.path.join(a.out, "baseline.joblib"))
    with open(os.path.join(a.out, "metrics.json"), "w") as f:
        json.dump(res, f, indent=2)
    print(json.dumps({k: res[k] for k in ("binary", "sizes")}, indent=2))
    print("technique micro-F1 %.4f  macro-F1 %.4f" % (res["techniques"]["micro_f1"], res["techniques"]["macro_f1"]))


if __name__ == "__main__":
    main()
