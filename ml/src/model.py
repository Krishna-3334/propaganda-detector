"""Multi-task propaganda detector: one shared transformer encoder, three heads.

  binary head     sentence -> propaganda / not
  technique head  sentence -> multi-label over 14 PTC techniques
  span head       token    -> inside / outside a propaganda fragment

The sentence-level and token-level heads share the encoder, following the
multi-granularity idea of Da San Martino et al. (2019).
"""
from __future__ import annotations

import json
import os

import torch
import torch.nn as nn
from transformers import AutoModel, AutoTokenizer


class PropagandaModel(nn.Module):
    def __init__(self, encoder, n_tech, dropout=0.1):
        super().__init__()
        self.encoder = encoder
        h = encoder.config.hidden_size
        self.drop = nn.Dropout(dropout)
        self.binary_head = nn.Linear(h, 1)
        self.tech_head = nn.Linear(h, n_tech)
        self.span_head = nn.Linear(h, 2)

    def forward(self, input_ids, attention_mask):
        hid = self.encoder(input_ids=input_ids, attention_mask=attention_mask).last_hidden_state
        hid = self.drop(hid)
        cls = hid[:, 0]
        return {
            "binary": self.binary_head(cls).squeeze(-1),
            "tech": self.tech_head(cls),
            "span": self.span_head(hid),
        }

    # ---- persistence -------------------------------------------------
    def save(self, out_dir, tokenizer, meta):
        os.makedirs(out_dir, exist_ok=True)
        self.encoder.save_pretrained(os.path.join(out_dir, "encoder"))
        tokenizer.save_pretrained(os.path.join(out_dir, "encoder"))
        heads = {k: v for k, v in self.state_dict().items() if not k.startswith("encoder.")}
        torch.save(heads, os.path.join(out_dir, "heads.pt"))
        with open(os.path.join(out_dir, "meta.json"), "w") as f:
            json.dump(meta, f, indent=2)

    @classmethod
    def load(cls, out_dir, device="cpu"):
        with open(os.path.join(out_dir, "meta.json")) as f:
            meta = json.load(f)
        enc_dir = os.path.join(out_dir, "encoder")
        tok = AutoTokenizer.from_pretrained(enc_dir)
        model = cls(AutoModel.from_pretrained(enc_dir), n_tech=len(meta["techniques"]))
        model.load_state_dict(torch.load(os.path.join(out_dir, "heads.pt"), map_location="cpu"), strict=False)
        return model.to(device).eval(), tok, meta
