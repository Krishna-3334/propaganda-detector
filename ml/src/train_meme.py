"""Meme track: frozen CLIP embeddings of the image and the caption + a small MLP head.

CLIP stays frozen, so the embeddings are computed once and cached; the head then
trains in seconds, even on a 4 GB GPU or a CPU. Three variants are trained
(text only, image only, text + image) so the report can state how much the image
adds, which the review noted is missing from the published results.

Binary (subtask 2b):
    python -m src.train_meme --task binary \
        --train_json data/semeval2024/subtask2b/train.json --dev_json data/semeval2024/subtask2b/val.json \
        --images data/semeval2024/subtask2b_images --out models/meme_binary
Techniques (subtask 2a):
    python -m src.train_meme --task techniques \
        --train_json data/semeval2024/subtask2a/train.json --dev_json data/semeval2024/subtask2a/validation.json \
        --images data/semeval2024/subtask2a_images --out models/meme_techniques
"""
from __future__ import annotations

import argparse
import json
import os

import numpy as np
import torch
import torch.nn as nn
from PIL import Image

from .meme_data import index_images, load_meme_json
from .metrics import best_threshold, binary_report, multilabel_report

CLIP_NAME = "openai/clip-vit-base-patch32"


def _feat(x):
    """transformers versions differ on whether get_*_features returns a tensor."""
    if not torch.is_tensor(x):
        x = x.pooler_output
    return nn.functional.normalize(x.float(), dim=-1)


@torch.no_grad()
def clip_embed(clip, proc, texts, images, device, batch_size=32):
    """Return (text_emb, image_emb) as float32 numpy arrays, L2-normalised."""
    T, I = [], []
    for i in range(0, len(texts), batch_size):
        tx = [t.replace("\\n", " ").replace("\n", " ")[:1000] or " " for t in texts[i:i + batch_size]]
        ims = [im.convert("RGB") for im in images[i:i + batch_size]]
        ti = proc(text=tx, return_tensors="pt", padding=True, truncation=True, max_length=77)
        ii = proc(images=ims, return_tensors="pt")
        T.append(_feat(clip.get_text_features(input_ids=ti["input_ids"].to(device),
                                              attention_mask=ti["attention_mask"].to(device))).cpu())
        I.append(_feat(clip.get_image_features(pixel_values=ii["pixel_values"].to(device))).cpu())
    return torch.cat(T).numpy().astype("float32"), torch.cat(I).numpy().astype("float32")


def embed_items(items, img_index, clip, proc, device, cache):
    if cache and os.path.exists(cache):
        z = np.load(cache, allow_pickle=True)
        return z["text"], z["image"], list(z["ids"])
    keep = [it for it in items if it["image"] and os.path.basename(it["image"]) in img_index]
    print(f"  {len(keep)}/{len(items)} entries have an image on disk")
    T, I = [], []
    for i in range(0, len(keep), 64):
        chunk = keep[i:i + 64]
        ims = [Image.open(img_index[os.path.basename(it["image"])]) for it in chunk]
        t, im = clip_embed(clip, proc, [it["text"] for it in chunk], ims, device)
        T.append(t); I.append(im)
        for x in ims:
            x.close()
        if (i // 64) % 10 == 0:
            print(f"  embedded {i + len(chunk)}/{len(keep)}")
    T, I, ids = np.concatenate(T), np.concatenate(I), [it["id"] for it in keep]
    if cache:
        np.savez(cache, text=T, image=I, ids=np.array(ids))
    return T, I, ids


class Head(nn.Module):
    def __init__(self, d_in, n_out, hidden=512, p=0.3):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(d_in, hidden), nn.ReLU(), nn.Dropout(p), nn.Linear(hidden, n_out))

    def forward(self, x):
        return self.net(x)


def build_x(T, I, modality):
    return {"text": T, "image": I, "both": np.concatenate([T, I], 1)}[modality]


def train_head(Xtr, Ytr, Xva, Yva, epochs=40, lr=1e-3, seed=13):
    torch.manual_seed(seed)
    Xtr, Ytr, Xva = torch.tensor(Xtr), torch.tensor(Ytr, dtype=torch.float), torch.tensor(Xva)
    head = Head(Xtr.shape[1], Ytr.shape[1])
    freq = Ytr.mean(0).clamp(1e-4, 1 - 1e-4)
    lossf = nn.BCEWithLogitsLoss(pos_weight=((1 - freq) / freq).sqrt().clamp(1, 15))
    opt = torch.optim.AdamW(head.parameters(), lr=lr, weight_decay=0.01)
    best, best_state = -1, None
    for ep in range(epochs):
        head.train()
        perm = torch.randperm(len(Xtr))
        for i in range(0, len(Xtr), 128):
            b = perm[i:i + 128]
            opt.zero_grad(); lossf(head(Xtr[b]), Ytr[b]).backward(); opt.step()
        head.eval()
        with torch.no_grad():
            pv = torch.sigmoid(head(Xva)).numpy()
        thr = best_threshold(Yva.ravel(), pv.ravel())
        from sklearn.metrics import f1_score
        f = f1_score(Yva, pv >= thr, average="micro" if Yva.shape[1] > 1 else "binary", zero_division=0)
        if f > best:
            best, best_state, best_thr = f, {k: v.clone() for k, v in head.state_dict().items()}, thr
    head.load_state_dict(best_state)
    return head.eval(), best_thr


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--task", choices=["binary", "techniques"], required=True)
    ap.add_argument("--train_json", required=True)
    ap.add_argument("--dev_json", required=True, help="labelled file used for testing")
    ap.add_argument("--images", required=True, nargs="+", help="folder(s) containing the meme images")
    ap.add_argument("--out", required=True)
    ap.add_argument("--clip", default=CLIP_NAME)
    ap.add_argument("--seed", type=int, default=13)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)

    from transformers import CLIPModel, CLIPProcessor
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    clip, proc = CLIPModel.from_pretrained(a.clip).to(device).eval(), CLIPProcessor.from_pretrained(a.clip)
    idx = {}
    for d in a.images:
        idx.update(index_images(d))

    tr_items, te_items = load_meme_json(a.train_json), load_meme_json(a.dev_json)
    print("embedding training memes"); Ttr, Itr, ids_tr = embed_items(tr_items, idx, clip, proc, device, os.path.join(a.out, "train_emb.npz"))
    print("embedding test memes");     Tte, Ite, ids_te = embed_items(te_items, idx, clip, proc, device, os.path.join(a.out, "test_emb.npz"))
    by_tr, by_te = {it["id"]: it for it in tr_items}, {it["id"]: it for it in te_items}

    if a.task == "binary":
        names = ["propagandistic"]
        Ytr = np.array([[by_tr[i]["binary"]] for i in ids_tr]); Yte = np.array([[by_te[i]["binary"]] for i in ids_te])
    else:
        names = sorted({l for it in tr_items for l in it["labels"]})
        n2i = {n: k for k, n in enumerate(names)}
        def onehot(its, ids):
            Y = np.zeros((len(ids), len(names)), dtype=int)
            for r, i in enumerate(ids):
                for l in its[i]["labels"]:
                    if l in n2i:
                        Y[r, n2i[l]] = 1
            return Y
        Ytr, Yte = onehot(by_tr, ids_tr), onehot(by_te, ids_te)

    # hold out 10% of training memes to pick the epoch and the threshold
    rng = np.random.RandomState(a.seed); perm = rng.permutation(len(ids_tr)); nv = max(1, len(perm) // 10)
    va, tr = perm[:nv], perm[nv:]
    results = {}
    for modality in ["text", "image", "both"]:
        X, Xte = build_x(Ttr, Itr, modality), build_x(Tte, Ite, modality)
        head, thr = train_head(X[tr], Ytr[tr], X[va], Ytr[va], seed=a.seed)
        with torch.no_grad():
            p = torch.sigmoid(head(torch.tensor(Xte))).numpy()
        if a.task == "binary":
            rep = binary_report(Yte[:, 0], p[:, 0] >= thr)
            from sklearn.metrics import f1_score
            rep["macro_f1"] = float(f1_score(Yte[:, 0], p[:, 0] >= thr, average="macro", zero_division=0))
        else:
            rep = multilabel_report(Yte, p >= thr, names)
        results[modality] = rep
        key = "macro_f1" if a.task == "binary" else "micro_f1"
        print(f"{modality:>6}: {key} {rep[key]:.4f}")
        if modality == "both":
            torch.save(head.state_dict(), os.path.join(a.out, "head.pt"))
            with open(os.path.join(a.out, "meta.json"), "w") as f:
                json.dump({"task": a.task, "labels": names, "threshold": thr, "clip": a.clip, "d_in": int(X.shape[1])}, f, indent=2)
    results["sizes"] = {"train": int(len(tr)), "val": int(len(va)), "test": int(len(ids_te))}
    with open(os.path.join(a.out, "metrics.json"), "w") as f:
        json.dump(results, f, indent=2)
    print("saved to", a.out)


class MemeDetector:
    """Loads CLIP once and any trained heads (binary and/or techniques)."""

    def __init__(self, dirs, device=None):
        from transformers import CLIPModel, CLIPProcessor
        self.device = torch.device(device or ("cuda" if torch.cuda.is_available() else "cpu"))
        self.heads = {}
        clip_name = CLIP_NAME
        for d in dirs:
            if not os.path.exists(os.path.join(d, "meta.json")):
                continue
            with open(os.path.join(d, "meta.json")) as f:
                meta = json.load(f)
            head = Head(meta["d_in"], len(meta["labels"]))
            head.load_state_dict(torch.load(os.path.join(d, "head.pt"), map_location="cpu"))
            self.heads[meta["task"]] = (head.eval(), meta)
            clip_name = meta["clip"]
        self.clip = CLIPModel.from_pretrained(clip_name).to(self.device).eval()
        self.proc = CLIPProcessor.from_pretrained(clip_name)

    @torch.no_grad()
    def predict(self, image, text):
        T, I = clip_embed(self.clip, self.proc, [text], [image], self.device)
        x = torch.tensor(np.concatenate([T, I], 1))
        out = {}
        if "binary" in self.heads:
            h, m = self.heads["binary"]
            p = float(torch.sigmoid(h(x))[0, 0])
            out["propaganda"], out["confidence"] = p >= m["threshold"], p
        if "techniques" in self.heads:
            h, m = self.heads["techniques"]
            p = torch.sigmoid(h(x))[0].tolist()
            out["techniques"] = sorted(({"name": n, "score": s} for n, s in zip(m["labels"], p) if s >= m["threshold"]),
                                       key=lambda d: -d["score"])
        return out


if __name__ == "__main__":
    main()
