"""Inference wrapper used by the web app and the cross-domain test."""
from __future__ import annotations

import re

import torch

from .model import PropagandaModel
from .train_text import tags_to_spans

_SENT = re.compile(r"[^\n.!?]+(?:[.!?]+[\"')\]]*|\n|$)")


def split_sentences(text):
    """[(start, sentence)] - simple rule-based splitter that keeps character offsets."""
    out = []
    for m in _SENT.finditer(text):
        s = m.group(0)
        lead = len(s) - len(s.lstrip())
        s2 = s.strip()
        if len(s2) > 1:
            out.append((m.start() + lead, s2))
    return out


class Detector:
    def __init__(self, model_dir, device=None):
        self.device = torch.device(device or ("cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"))
        self.model, self.tok, self.meta = PropagandaModel.load(model_dir, self.device)
        self.thr = self.meta["thresholds"]
        self.techniques = self.meta["techniques"]

    @torch.no_grad()
    def predict_sentences(self, sentences, batch_size=16):
        res = []
        for i in range(0, len(sentences), batch_size):
            chunk = sentences[i:i + batch_size]
            enc = self.tok(chunk, truncation=True, max_length=self.meta.get("max_len", 160), padding=True,
                           return_offsets_mapping=True, return_tensors="pt")
            offs = enc.pop("offset_mapping").tolist()
            o = self.model(enc["input_ids"].to(self.device), enc["attention_mask"].to(self.device))
            pb = torch.sigmoid(o["binary"]).cpu().tolist()
            pt = torch.sigmoid(o["tech"]).cpu().tolist()
            ps = torch.softmax(o["span"], -1)[..., 1].cpu().tolist()
            for j, _ in enumerate(chunk):
                is_prop = pb[j] >= self.thr["binary"]
                techs = sorted(((self.techniques[k], p) for k, p in enumerate(pt[j]) if p >= self.thr["tech"]),
                               key=lambda x: -x[1]) if is_prop else []
                spans = tags_to_spans(ps[j], [tuple(x) for x in offs[j]], self.thr["span"]) if is_prop else []
                res.append({"propaganda": bool(is_prop), "confidence": float(pb[j]),
                            "techniques": [{"name": n, "score": float(p)} for n, p in techs], "spans": spans})
        return res

    def predict(self, text):
        """Analyse free text. Spans are returned as offsets into the original text."""
        sents = split_sentences(text)
        preds = self.predict_sentences([s for _, s in sents]) if sents else []
        out = []
        for (start, s), p in zip(sents, preds):
            p["sentence"], p["start"] = s, start
            p["spans"] = [(start + b, start + e) for b, e in p["spans"]]
            out.append(p)
        conf = max((p["confidence"] for p in out), default=0.0)
        return {"propaganda": any(p["propaganda"] for p in out), "confidence": conf, "sentences": out}
