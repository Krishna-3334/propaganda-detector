"""Builds tiny synthetic data and tiny randomly-initialised models, so the whole
pipeline can be smoke-tested offline in about a minute.

    python tests/make_synthetic.py /tmp/synth
The numbers this produces mean nothing; it only proves the code runs end to end.
"""
import json, os, random, sys
from PIL import Image

root = sys.argv[1] if len(sys.argv) > 1 else "/tmp/synth"
rnd = random.Random(0)
NEUTRAL = ["The council met on Tuesday to review the budget.", "Officials said the report will be published next month.",
           "The bridge was closed for repairs over the weekend.", "Researchers measured rainfall across three districts.",
           "The minister answered questions from reporters.", "Shares closed slightly higher after the announcement."]
LOADED = [("These {x} are destroying our great nation.", "Loaded_Language", ["traitorous cowards", "vile parasites", "corrupt elites"]),
          ("Either you stand with us or you {x}.", "Black-and-White_Fallacy", ["hate freedom", "side with the enemy"]),
          ("Everyone knows the {x} cannot be trusted.", "Name_Calling,Labeling", ["lying media", "radical mob"]),
          ("Wake up before {x}!", "Appeal_to_fear-prejudice", ["they take everything from you", "it is too late for your children"])]

def article():
    lines, labels, pos = [], [], 0
    for _ in range(rnd.randint(8, 14)):
        if rnd.random() < 0.35:
            tpl, tech, fills = rnd.choice(LOADED); x = rnd.choice(fills)
            line = tpl.format(x=x); b = pos + line.index(x); labels.append((tech, b, b + len(x)))
        else:
            line = rnd.choice(NEUTRAL)
        lines.append(line); pos += len(line) + 1
        if rnd.random() < 0.2:
            lines.append(""); pos += 1
    return "\n".join(lines), labels

ds = os.path.join(root, "datasets")
for split, n in [("train", 40), ("dev", 8)]:
    for d in (f"{split}-articles", f"{split}-labels-task-si", f"{split}-labels-task-flc-tc"):
        os.makedirs(os.path.join(ds, d), exist_ok=True)
    for k in range(n):
        aid = f"{'7' if split == 'train' else '8'}{k:05d}"
        text, labels = article()
        open(os.path.join(ds, f"{split}-articles", f"article{aid}.txt"), "w").write(text)
        with open(os.path.join(ds, f"{split}-labels-task-flc-tc", f"article{aid}.task-flc-tc.labels"), "w") as f:
            for t, b, e in labels: f.write(f"{aid}\t{t}\t{b}\t{e}\n")
        with open(os.path.join(ds, f"{split}-labels-task-si", f"article{aid}.task-si.labels"), "w") as f:
            for t, b, e in labels: f.write(f"{aid}\t{b}\t{e}\n")

# tiny RoBERTa-style encoder + tokenizer
from tokenizers import ByteLevelBPETokenizer
from transformers import RobertaConfig, RobertaModel
corpus = NEUTRAL + [t.format(x=x) for t, _, xs in LOADED for x in xs]
bpe = ByteLevelBPETokenizer(); bpe.train_from_iterator(corpus, vocab_size=400, special_tokens=["<s>", "<pad>", "</s>", "<unk>", "<mask>"])
td = os.path.join(root, "tiny_roberta"); os.makedirs(td, exist_ok=True)
from tokenizers.processors import TemplateProcessing
from transformers import PreTrainedTokenizerFast
bpe._tokenizer.post_processor = TemplateProcessing(single="<s> $A </s>", special_tokens=[("<s>", 0), ("</s>", 2)])
PreTrainedTokenizerFast(tokenizer_object=bpe._tokenizer, bos_token="<s>", eos_token="</s>", pad_token="<pad>",
                        unk_token="<unk>", cls_token="<s>", sep_token="</s>", mask_token="<mask>").save_pretrained(td)
RobertaModel(RobertaConfig(vocab_size=400, hidden_size=64, num_hidden_layers=2, num_attention_heads=2,
                           intermediate_size=128, max_position_embeddings=200, pad_token_id=1)).save_pretrained(td)

# memes
md = os.path.join(root, "memes"); os.makedirs(os.path.join(md, "img"), exist_ok=True)
TECHS = ["Smears", "Loaded Language", "Name calling/Labeling"]
for name, n in [("train", 80), ("val", 24)]:
    b, m = [], []
    for k in range(n):
        prop = rnd.random() < 0.6; fn = f"{name}_{k}.png"
        Image.new("RGB", (64, 64), (200 if prop else 30, rnd.randint(0, 255), 60)).save(os.path.join(md, "img", fn))
        tpl, _, fills = rnd.choice(LOADED)
        txt = tpl.format(x=rnd.choice(fills)).upper() if prop else rnd.choice(NEUTRAL)
        b.append({"id": f"{name}{k}", "text": txt, "image": fn, "label": "propagandistic" if prop else "non_propagandistic"})
        m.append({"id": f"{name}{k}", "text": txt, "image": fn, "labels": rnd.sample(TECHS, rnd.randint(1, 2)) if prop else []})
    json.dump(b, open(os.path.join(md, f"2b_{name}.json"), "w")); json.dump(m, open(os.path.join(md, f"2a_{name}.json"), "w"))

# tiny CLIP
from transformers import CLIPConfig, CLIPImageProcessor, CLIPModel, CLIPProcessor, CLIPTokenizerFast
cd = os.path.join(root, "tiny_clip"); os.makedirs(cd, exist_ok=True)
vocab = {"<|startoftext|>": 0, "<|endoftext|>": 1}
for w in sorted({w.lower() for s in corpus for w in s.replace(".", " ").replace("!", " ").split()}):
    for ch in w: vocab.setdefault(ch, len(vocab)); vocab.setdefault(ch + "</w>", len(vocab))
json.dump(vocab, open(os.path.join(cd, "vocab.json"), "w")); open(os.path.join(cd, "merges.txt"), "w").write("#version: 0.2\n")
tok = CLIPTokenizerFast(vocab_file=os.path.join(cd, "vocab.json"), merges_file=os.path.join(cd, "merges.txt"), model_max_length=77)
CLIPProcessor(image_processor=CLIPImageProcessor(size={"shortest_edge": 32}, crop_size={"height": 32, "width": 32}), tokenizer=tok).save_pretrained(cd)
cfg = CLIPConfig(text_config=dict(vocab_size=len(vocab), hidden_size=32, num_hidden_layers=1, num_attention_heads=2, intermediate_size=64,
                                  max_position_embeddings=77, eos_token_id=1, bos_token_id=0, pad_token_id=1, projection_dim=32),
                 vision_config=dict(hidden_size=32, num_hidden_layers=1, num_attention_heads=2, intermediate_size=64, image_size=32, patch_size=16, projection_dim=32),
                 projection_dim=32)
CLIPModel(cfg).save_pretrained(cd)
print("synthetic data and tiny models written to", root)
