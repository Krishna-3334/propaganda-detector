"""Loader for the Propaganda Techniques Corpus (PTC, SemEval-2020 Task 11 release).

Expected layout after `tar -xvf ptc-corpus.tgz` (the folder is called `datasets`):

    datasets/train-articles/article<ID>.txt
    datasets/train-labels-task-si/article<ID>.task-si.labels          id <TAB> begin <TAB> end
    datasets/train-labels-task-flc-tc/article<ID>.task-flc-tc.labels  id <TAB> technique <TAB> begin <TAB> end
    datasets/dev-articles/ ...   (same pattern; used as the held-out test set when its labels exist)

Articles are stored one sentence per line, so a sentence is a non-empty line.
Every sentence becomes one training example carrying three kinds of label:
  * binary     - 1 if any annotated fragment overlaps the sentence
  * techniques - multi-hot vector over the technique inventory
  * spans      - character spans (relative to the sentence) of the fragments
"""
from __future__ import annotations

import glob
import os
import random
import re
from dataclasses import dataclass, field

TECHNIQUES = [
    "Appeal_to_Authority",
    "Appeal_to_fear-prejudice",
    "Bandwagon,Reductio_ad_hitlerum",
    "Black-and-White_Fallacy",
    "Causal_Oversimplification",
    "Doubt",
    "Exaggeration,Minimisation",
    "Flag-Waving",
    "Loaded_Language",
    "Name_Calling,Labeling",
    "Repetition",
    "Slogans",
    "Thought-terminating_Cliches",
    "Whataboutism,Straw_Men,Red_Herring",
]
TECH2ID = {t: i for i, t in enumerate(TECHNIQUES)}


@dataclass
class Sentence:
    article_id: str
    start: int                      # character offset of the sentence in the article
    text: str
    spans: list = field(default_factory=list)       # [(begin, end, technique)] relative to the sentence
    binary: int = 0
    techniques: list = field(default_factory=lambda: [0] * len(TECHNIQUES))


def _read_tc_labels(path):
    out = []
    if not os.path.exists(path):
        return out
    with open(path, encoding="utf-8") as f:
        for line in f:
            parts = line.rstrip("\n").split("\t")
            if len(parts) >= 4:
                out.append((int(parts[2]), int(parts[3]), parts[1]))
    return out


def _read_si_labels(path):
    out = []
    if not os.path.exists(path):
        return out
    with open(path, encoding="utf-8") as f:
        for line in f:
            parts = line.rstrip("\n").split("\t")
            if len(parts) >= 3:
                out.append((int(parts[1]), int(parts[2]), None))
    return out


# (label folder suffix, label file suffix). The registered PTC download and the
# public Zenodo release (datasets-v2.tgz) hold the same labels under different names.
TC_LAYOUTS = [("labels-task-flc-tc", "task-flc-tc"), ("labels-task2-technique-classification", "task2-TC")]
SI_LAYOUTS = [("labels-task-si", "task-si"), ("labels-task1-span-identification", "task1-SI")]


def split_has_labels(root, split):
    return any(glob.glob(os.path.join(root, f"{split}-{folder}", "*.labels")) for folder, _ in TC_LAYOUTS + SI_LAYOUTS)


def load_split(root, split):
    """Return {article_id: [Sentence, ...]} for one split folder (train / dev)."""
    art_dir = os.path.join(root, f"{split}-articles")
    files = sorted(glob.glob(os.path.join(art_dir, "*.txt")))
    if not files:
        raise FileNotFoundError(f"No articles found in {art_dir}. Point --ptc_dir at the `datasets` folder.")
    articles = {}
    for fp in files:
        aid = re.sub(r"^article", "", os.path.splitext(os.path.basename(fp))[0])
        with open(fp, encoding="utf-8") as f:
            text = f.read()
        labels = []
        for folder, suffix in TC_LAYOUTS:
            labels = _read_tc_labels(os.path.join(root, f"{split}-{folder}", f"article{aid}.{suffix}.labels"))
            if labels:
                break
        if not labels:   # fall back to span-only labels
            for folder, suffix in SI_LAYOUTS:
                labels = _read_si_labels(os.path.join(root, f"{split}-{folder}", f"article{aid}.{suffix}.labels"))
                if labels:
                    break
        sents, pos = [], 0
        for line in text.split("\n"):
            s_start, s_end = pos, pos + len(line)
            pos = s_end + 1
            if not line.strip():
                continue
            s = Sentence(article_id=aid, start=s_start, text=line)
            for (b, e, tech) in labels:
                ob, oe = max(b, s_start), min(e, s_end)
                if ob < oe:
                    s.spans.append((ob - s_start, oe - s_start, tech))
                    s.binary = 1
                    if tech in TECH2ID:
                        s.techniques[TECH2ID[tech]] = 1
            sents.append(s)
        articles[aid] = sents
    return articles


def load_ptc(root, seed=13, val_frac=0.1, test_frac=0.15):
    """Article-level splits, so no article contributes sentences to two sets.

    If the dev folder has gold labels it becomes the test set; otherwise a test
    set is carved out of the training articles.
    """
    train_arts = load_split(root, "train")
    ids = sorted(train_arts)
    random.Random(seed).shuffle(ids)
    if split_has_labels(root, "dev"):
        test_arts = load_split(root, "dev")
        test = [s for a in sorted(test_arts) for s in test_arts[a]]
        n_val = max(1, int(len(ids) * val_frac))
        val_ids, train_ids = ids[:n_val], ids[n_val:]
    else:
        n_val = max(1, int(len(ids) * val_frac))
        n_test = max(1, int(len(ids) * test_frac))
        val_ids, test_ids, train_ids = ids[:n_val], ids[n_val:n_val + n_test], ids[n_val + n_test:]
        test = [s for a in test_ids for s in train_arts[a]]
    train = [s for a in train_ids for s in train_arts[a]]
    val = [s for a in val_ids for s in train_arts[a]]
    return train, val, test


def merge_spans(spans):
    """Merge overlapping (begin, end) pairs."""
    out = []
    for b, e in sorted((s[0], s[1]) for s in spans):
        if out and b <= out[-1][1]:
            out[-1] = (out[-1][0], max(out[-1][1], e))
        else:
            out.append((b, e))
    return out
