"""Fine-tune the multi-task text detector on PTC.

Colab (T4):   python -m src.train_text --ptc_dir data/datasets --model roberta-base --out models/text
Laptop 4 GB:  python -m src.train_text --ptc_dir data/datasets --model distilroberta-base \
                  --batch_size 8 --grad_accum 2 --max_len 128 --out models/text
"""
from __future__ import annotations

import argparse
import json
import os
import random
import time

import numpy as np
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, Dataset
from transformers import AutoModel, AutoTokenizer, get_linear_schedule_with_warmup

from .metrics import best_threshold, binary_report, multilabel_report, span_prf
from .model import PropagandaModel
from .ptc_data import TECHNIQUES, load_ptc, merge_spans


class SentenceDataset(Dataset):
    def __init__(self, sents, tok, max_len):
        self.sents, self.tok, self.max_len = sents, tok, max_len

    def __len__(self):
        return len(self.sents)

    def __getitem__(self, i):
        s = self.sents[i]
        enc = self.tok(s.text, truncation=True, max_length=self.max_len, return_offsets_mapping=True)
        gold = merge_spans(s.spans)
        tags = []
        for (b, e) in enc["offset_mapping"]:
            if b == e:                                   # special token
                tags.append(-100)
            else:
                tags.append(int(any(b < ge and e > gb for gb, ge in gold)))
        return {"input_ids": enc["input_ids"], "attention_mask": enc["attention_mask"], "tags": tags,
                "offsets": enc["offset_mapping"], "binary": s.binary, "tech": s.techniques, "idx": i}


def make_collate(pad_id):
    def collate(batch):
        n = max(len(b["input_ids"]) for b in batch)
        def pad(key, value):
            return torch.tensor([b[key] + [value] * (n - len(b[key])) for b in batch])
        return {
            "input_ids": pad("input_ids", pad_id),
            "attention_mask": pad("attention_mask", 0),
            "tags": pad("tags", -100),
            "binary": torch.tensor([b["binary"] for b in batch], dtype=torch.float),
            "tech": torch.tensor([b["tech"] for b in batch], dtype=torch.float),
            "offsets": [b["offsets"] for b in batch],
            "idx": [b["idx"] for b in batch],
        }
    return collate


def tags_to_spans(probs, offsets, thr):
    """Turn per-token probabilities into merged character spans."""
    spans = []
    for p, (b, e) in zip(probs, offsets):
        if b == e or p < thr:
            continue
        if spans and b - spans[-1][1] <= 1:              # bridge the space between adjacent tokens
            spans[-1] = (spans[-1][0], e)
        else:
            spans.append((b, e))
    return spans


@torch.no_grad()
def predict(model, loader, device, amp):
    model.eval()
    out = {"binary": [], "tech": [], "span": [], "offsets": [], "idx": []}
    for batch in loader:
        with torch.autocast(device_type=device.type, enabled=amp):
            o = model(batch["input_ids"].to(device), batch["attention_mask"].to(device))
        out["binary"].append(torch.sigmoid(o["binary"].float()).cpu().numpy())
        out["tech"].append(torch.sigmoid(o["tech"].float()).cpu().numpy())
        sp = torch.softmax(o["span"].float(), -1)[..., 1].cpu().numpy()
        for row, offs in zip(sp, batch["offsets"]):
            out["span"].append(row[:len(offs)])
        out["offsets"].extend(batch["offsets"])
        out["idx"].extend(batch["idx"])
    out["binary"] = np.concatenate(out["binary"])
    out["tech"] = np.concatenate(out["tech"])
    return out


def evaluate(pred, sents, thr):
    y = np.array([sents[i].binary for i in pred["idx"]])
    T = np.array([sents[i].techniques for i in pred["idx"]])
    gold = [merge_spans(sents[i].spans) for i in pred["idx"]]
    pb = pred["binary"] >= thr["binary"]
    # the sentence-level decision gates the finer-grained outputs
    pt = (pred["tech"] >= thr["tech"]) & pb[:, None]
    ps = [tags_to_spans(p, o, thr["span"]) if keep else [] for p, o, keep in zip(pred["span"], pred["offsets"], pb)]
    return {"binary": binary_report(y, pb), "techniques": multilabel_report(T, pt, TECHNIQUES), "spans": span_prf(gold, ps)}


def tune_thresholds(pred, sents):
    y = np.array([sents[i].binary for i in pred["idx"]])
    T = np.array([sents[i].techniques for i in pred["idx"]])
    gold = [merge_spans(sents[i].spans) for i in pred["idx"]]
    thr = {"binary": best_threshold(y, pred["binary"])}
    thr["tech"] = best_threshold(T.ravel(), pred["tech"].ravel())
    grid = np.arange(0.2, 0.81, 0.1)
    f = [span_prf(gold, [tags_to_spans(p, o, t) for p, o in zip(pred["span"], pred["offsets"])])["f1"] for t in grid]
    thr["span"] = float(grid[int(np.argmax(f))])
    return thr


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ptc_dir", required=True, help="path to the extracted `datasets` folder")
    ap.add_argument("--model", default="roberta-base")
    ap.add_argument("--out", default="models/text")
    ap.add_argument("--epochs", type=int, default=4)
    ap.add_argument("--batch_size", type=int, default=16)
    ap.add_argument("--grad_accum", type=int, default=1)
    ap.add_argument("--lr", type=float, default=2e-5)
    ap.add_argument("--max_len", type=int, default=160)
    ap.add_argument("--seed", type=int, default=13)
    ap.add_argument("--limit", type=int, default=0, help="use only N training sentences (quick test)")
    a = ap.parse_args()

    random.seed(a.seed); np.random.seed(a.seed); torch.manual_seed(a.seed)
    device = torch.device("cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu")
    amp = device.type == "cuda"
    print("device:", device)

    train, val, test = load_ptc(a.ptc_dir, seed=a.seed)
    if a.limit:
        train = train[:a.limit]
    print(f"sentences  train={len(train)}  val={len(val)}  test={len(test)}  "
          f"propaganda share in train={np.mean([s.binary for s in train]):.3f}")

    tok = AutoTokenizer.from_pretrained(a.model)
    model = PropagandaModel(AutoModel.from_pretrained(a.model), n_tech=len(TECHNIQUES)).to(device)
    collate = make_collate(tok.pad_token_id or 0)
    dl_train = DataLoader(SentenceDataset(train, tok, a.max_len), batch_size=a.batch_size, shuffle=True, collate_fn=collate)
    dl_val = DataLoader(SentenceDataset(val, tok, a.max_len), batch_size=a.batch_size * 2, collate_fn=collate)
    dl_test = DataLoader(SentenceDataset(test, tok, a.max_len), batch_size=a.batch_size * 2, collate_fn=collate)

    # class weights: propaganda sentences and rare techniques are the minority
    pos = float(np.mean([s.binary for s in train]))
    w_bin = torch.tensor(min(10.0, (1 - pos) / max(pos, 1e-3)), device=device)
    tfreq = np.array([s.techniques for s in train]).mean(0)
    w_tech = torch.tensor(np.clip(np.sqrt((1 - tfreq) / np.maximum(tfreq, 1e-4)), 1, 15), dtype=torch.float, device=device)
    loss_bin = nn.BCEWithLogitsLoss(pos_weight=w_bin)
    loss_tech = nn.BCEWithLogitsLoss(pos_weight=w_tech)
    loss_span = nn.CrossEntropyLoss(ignore_index=-100, weight=torch.tensor([1.0, 3.0], device=device))

    opt = torch.optim.AdamW(model.parameters(), lr=a.lr, weight_decay=0.01)
    steps = max(1, len(dl_train) * a.epochs // a.grad_accum)
    sched = get_linear_schedule_with_warmup(opt, int(0.06 * steps), steps)
    scaler = torch.amp.GradScaler("cuda", enabled=amp)

    best, history = -1.0, []
    for ep in range(1, a.epochs + 1):
        model.train(); t0 = time.time(); tot = 0.0
        opt.zero_grad()
        for i, batch in enumerate(dl_train, 1):
            with torch.autocast(device_type=device.type, enabled=amp):
                o = model(batch["input_ids"].to(device), batch["attention_mask"].to(device))
                loss = (loss_bin(o["binary"].float(), batch["binary"].to(device))
                        + loss_tech(o["tech"].float(), batch["tech"].to(device))
                        + loss_span(o["span"].float().view(-1, 2), batch["tags"].to(device).view(-1)))
            scaler.scale(loss / a.grad_accum).backward()
            if i % a.grad_accum == 0 or i == len(dl_train):
                scaler.unscale_(opt)
                torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
                scaler.step(opt); scaler.update(); opt.zero_grad(); sched.step()
            tot += loss.item()
            if i % 100 == 0:
                print(f"  epoch {ep} step {i}/{len(dl_train)} loss {tot / i:.4f}")
        pv = predict(model, dl_val, device, amp)
        thr = tune_thresholds(pv, val)
        mv = evaluate(pv, val, thr)
        score = mv["binary"]["f1"] + mv["techniques"]["micro_f1"] + mv["spans"]["f1"]
        history.append({"epoch": ep, "train_loss": tot / max(1, len(dl_train)), "val": mv})
        print(f"epoch {ep}  loss {tot / max(1, len(dl_train)):.4f}  val binary-F1 {mv['binary']['f1']:.4f}  "
              f"tech micro-F1 {mv['techniques']['micro_f1']:.4f}  span-F1 {mv['spans']['f1']:.4f}  ({time.time() - t0:.0f}s)")
        if score > best:
            best = score
            model.save(a.out, tok, {"base_model": a.model, "techniques": TECHNIQUES, "thresholds": thr, "max_len": a.max_len})

    model, tok, meta = PropagandaModel.load(a.out, device)
    mt = evaluate(predict(model, dl_test, device, amp), test, meta["thresholds"])
    result = {"test": mt, "thresholds": meta["thresholds"], "history": history, "base_model": a.model,
              "sizes": {"train": len(train), "val": len(val), "test": len(test)}}
    with open(os.path.join(a.out, "metrics.json"), "w") as f:
        json.dump(result, f, indent=2)
    print("\nTEST (unseen articles)")
    print(f"  sentence-level  P {mt['binary']['precision']:.4f}  R {mt['binary']['recall']:.4f}  F1 {mt['binary']['f1']:.4f}")
    print(f"  techniques      micro-F1 {mt['techniques']['micro_f1']:.4f}  macro-F1 {mt['techniques']['macro_f1']:.4f}")
    print(f"  spans           P {mt['spans']['precision']:.4f}  R {mt['spans']['recall']:.4f}  F1 {mt['spans']['f1']:.4f}")
    print("saved to", a.out)


if __name__ == "__main__":
    main()
