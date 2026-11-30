"""Loader for SemEval-2024 Task 4 (persuasion techniques in memes).

Each json file is a list of entries such as
    {"id": "125", "text": "...", "image": "prop_meme_125.png", "labels": ["Smears", ...]}   subtask 1 / 2a
    {"id": "125", "text": "...", "image": "prop_meme_125.png", "label": "propagandistic"}   subtask 2b
Images are looked up by file name anywhere under the image folder you pass in.
"""
from __future__ import annotations

import json
import os


def load_meme_json(path):
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    items = []
    for d in data:
        labels = d.get("labels")
        label = d.get("label")
        if label is not None:
            binary = int(str(label).lower().startswith("prop"))
        elif labels is not None:
            binary = int(len(labels) > 0)
        else:
            binary = None
        items.append({"id": str(d.get("id")), "text": d.get("text") or "", "image": d.get("image"),
                      "labels": labels or [], "binary": binary})
    return items


def index_images(root):
    idx = {}
    for dp, _, files in os.walk(root):
        for fn in files:
            if fn.lower().endswith((".png", ".jpg", ".jpeg", ".webp", ".gif")):
                idx.setdefault(fn, os.path.join(dp, fn))
    return idx
