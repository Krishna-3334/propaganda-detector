"""Figure 2 (multi-task model) and Figure 3 (system architecture) as SVG.

    python make_arch_figs.py <out_dir>
"""
import json
import sys
from html import escape
from pathlib import Path

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent)
META = json.loads((Path(__file__).resolve().parents[2] / "ml" / "models" / "text" / "meta.json").read_text())
THR = META["thresholds"]

FONT = "Helvetica Neue, Helvetica, Arial, sans-serif"
INK, MUTED, LINE = "#1D2329", "#55606A", "#5B6670"
BLUE = {"head": "#1F4E79", "fill": "#EEF4FA", "line": "#9DB9D6"}
BRONZE = {"head": "#8A5410", "fill": "#FCF3E6", "line": "#DDB98A"}
GREY = {"head": "#2F3B45", "fill": "#F3F4F5", "line": "#B7BEC4"}
GREEN = {"head": "#2E5E4E", "fill": "#EEF6F2", "line": "#A9CBBD"}


class Svg:
    def __init__(self, w, h):
        self.w, self.h, self.o = w, h, [f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">',
                                        f'<rect width="{w}" height="{h}" fill="#FFFFFF"/>',
                                        '<defs><marker id="ah" markerWidth="10" markerHeight="10" refX="9" refY="5" orient="auto">'
                                        f'<path d="M0,0 L10,5 L0,10 Z" fill="{LINE}"/></marker></defs>']

    def text(self, x, y, s, size=14, weight="400", fill=INK, anchor="start", extra=""):
        self.o.append(f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" fill="{fill}" text-anchor="{anchor}" '
                      f'font-family="{FONT}" {extra}>{escape(s)}</text>')

    def box(self, x, y, w, h, pal, title, lines=(), tag=None, center=False):
        self.o.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{pal["fill"]}" stroke="{pal["line"]}" stroke-width="1.5"/>')
        cx = x + w / 2
        ty = y + 28
        if tag:
            self.text(x + 14, y + 22, tag, 11, "700", pal["head"], extra='letter-spacing="1.3"')
            ty = y + 48
        self.text(cx if center else x + 14, ty, title, 16, "700", pal["head"], "middle" if center else "start")
        yy = ty + 24
        for ln in lines:
            bold = ln.startswith("**")
            self.text(cx if center else x + 14, yy, ln.strip("*"), 13.5, "700" if bold else "400", INK if bold else "#2B333A",
                      "middle" if center else "start")
            yy += 20

    def arrow(self, x1, y1, x2, y2, label=None, dash=False, lx=None, ly=None):
        d = ' stroke-dasharray="6 4"' if dash else ""
        self.o.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{LINE}" stroke-width="2.2"{d} marker-end="url(#ah)"/>')
        if label:
            self.text(lx if lx is not None else (x1 + x2) / 2 + 8, ly if ly is not None else (y1 + y2) / 2 + 4, label, 12, "400", MUTED,
                      extra='font-style="italic"')

    def path(self, d, dash=False):
        dd = ' stroke-dasharray="6 4"' if dash else ""
        self.o.append(f'<path d="{d}" fill="none" stroke="{LINE}" stroke-width="2.2"{dd} marker-end="url(#ah)"/>')

    def save(self, name):
        self.o.append("</svg>")
        (OUT / name).write_text("\n".join(self.o))
        print("wrote", OUT / name)


# ------------------------------------------------------------------ Figure 2: multi-task model
s = Svg(1500, 1080)
s.text(40, 46, "Multi-task model", 24, "700")
s.text(40, 72, "One shared RoBERTa-base encoder; three heads trained together, so every gradient reaches the same encoder", 14, "400", MUTED)

W1, X1 = 760, 370
s.box(X1, 100, W1, 72, GREY, "Input sentence", ["e.g. “They are traitors who sold out the nation.”"], center=True)
s.arrow(X1 + W1 / 2, 172, X1 + W1 / 2, 206)
s.box(X1, 208, W1, 72, GREY, "RoBERTa byte-pair tokenizer", [f"<s> They are traitors … </s> · up to {META['max_len']} tokens · offset mapping kept"], center=True)
s.arrow(X1 + W1 / 2, 280, X1 + W1 / 2, 314)
s.box(X1, 316, W1, 140, BLUE, "RoBERTa-base encoder (shared)",
      ["12 transformer layers · hidden size 768 · 12 attention heads", "about 125 million parameters, pre-trained checkpoint",
       "dropout 0.1 on the output", "**one 768-dimensional vector per token; <s> summarises the sentence"], center=True)
# token vectors strip
tx0, ty0 = X1 + 40, 486
toks = ["<s>", "They", "are", "trait", "ors", "who", "…", "</s>"]
tw = (W1 - 80) / len(toks)
for i, tk in enumerate(toks):
    pal = BRONZE if i == 0 else BLUE
    s.o.append(f'<rect x="{tx0 + i * tw + 4}" y="{ty0}" width="{tw - 8}" height="44" rx="6" fill="#FFFFFF" stroke="{pal["head"]}" stroke-width="1.4"/>')
    s.text(tx0 + i * tw + tw / 2, ty0 + 28, tk, 13, "700" if i == 0 else "400", pal["head"], "middle")
for i in range(len(toks)):
    s.o.append(f'<line x1="{tx0 + i * tw + tw / 2}" y1="456" x2="{tx0 + i * tw + tw / 2}" y2="{ty0 - 2}" stroke="#B7BEC4" stroke-width="1.2"/>')

# heads
HY, HW, HH = 640, 400, 140
hx = [70, 550, 1030]
s.box(hx[0], HY, HW, HH, BRONZE, "① Binary head", ["Linear 768 → 1 on <s>, sigmoid", "P(sentence contains propaganda)",
                                                    f"decision threshold {THR['binary']:.2f}"], tag="SENTENCE")
s.box(hx[1], HY, HW, HH, BRONZE, "② Technique head", ["Linear 768 → 14 on <s>", "one sigmoid per technique (multi-label)",
                                                       f"shared threshold {THR['tech']:.2f}"], tag="SENTENCE")
s.box(hx[2], HY, HW, HH, BLUE, "③ Span head", ["Linear 768 → 2 on every token", "softmax: inside / outside a fragment",
                                                f"threshold {THR['span']:.2f}"], tag="TOKEN")
first_x = tx0 + tw / 2
s.path(f"M{first_x},{ty0 + 44} L{first_x},600 L{hx[0] + HW / 2},600 L{hx[0] + HW / 2},{HY - 3}")
s.path(f"M{first_x},600 L{hx[1] + HW / 2},600 L{hx[1] + HW / 2},{HY - 3}")
s.path(f"M{tx0 + 5 * tw + tw / 2},{ty0 + 44} L{tx0 + 5 * tw + tw / 2},612 L{hx[2] + HW / 2},612 L{hx[2] + HW / 2},{HY - 3}")

# outputs
OY = 850
outs = [("Verdict + probability", "flagged if P ≥ threshold"), ("Named techniques", "shown only for flagged sentences"),
        ("Highlighted fragments", "tokens joined → character offsets")]
for x, (t1, t2) in zip(hx, outs):
    s.arrow(x + HW / 2, HY + HH, x + HW / 2, OY - 3)
    s.o.append(f'<rect x="{x}" y="{OY}" width="{HW}" height="70" rx="35" fill="#FFFFFF" stroke="#2F3B45" stroke-width="1.5"/>')
    s.text(x + HW / 2, OY + 30, t1, 15, "700", "#2F3B45", "middle")
    s.text(x + HW / 2, OY + 52, t2, 12.5, "400", MUTED, "middle")
s.o.append(f'<line x1="{hx[0] + HW}" y1="{OY + 35}" x2="{hx[1] - 4}" y2="{OY + 35}" stroke="{LINE}" stroke-width="1.6" stroke-dasharray="5 4" marker-end="url(#ah)"/>')
s.text(40, 1000, "Training loss:  L = L_bin + L_tech + L_span   (class-weighted binary cross-entropy, per-class weighted BCE, token cross-entropy with inside weight 3)",
       13.5, "400", INK)
s.text(40, 1030, "Thresholds are tuned on the validation set and stored with the model in meta.json. The sentence decision gates the technique output (dashed arrow) and the span output in the same way.",
       12.5, "400", MUTED)
s.save("fig2_multitask_model.svg")

# ------------------------------------------------------------------ Figure 3: system architecture
s = Svg(1600, 900)
s.text(40, 46, "System architecture", 24, "700")
s.text(40, 72, "Three tiers: a React single-page app, a FastAPI service, and storage plus the machine-learning code behind a gateway", 14, "400", MUTED)

# tier labels
for y, lab in [(150, "PRESENTATION"), (390, "APPLICATION"), (690, "DATA AND MODELS")]:
    s.text(40, y, lab, 11.5, "700", MUTED, extra='letter-spacing="1.6"')

s.box(200, 110, 560, 190, BLUE, "Browser · React single-page app", [
    "React 18 + TypeScript, built with Vite, Tailwind CSS", "11 screens: dashboard, text, meme, investigation,",
    "history, performance, reports, profile, settings…", "TanStack Query for server state; JWT kept in the browser"], tag="CLIENT")
s.box(880, 140, 300, 130, GREY, "nginx", ["serves the built frontend", "forwards /api to FastAPI", "(Docker Compose deployment)"], tag="PRODUCTION")
s.arrow(877, 205, 763, 205, "serves the app", lx=775, ly=196)

s.box(200, 360, 1180, 230, GREEN, "FastAPI service", [], tag="BACKEND")
mods = [("Auth", ["Argon2id passwords", "JWT sessions", "rate limiting"]),
        ("Analysis API", ["text and meme", "endpoints, history", "investigations"]),
        ("Reports", ["PDF export with", "ReportLab"]),
        ("Performance", ["reads metrics.json and", "evaluation.json at", "request time"]),
        ("ML gateway", ["the only module that", "imports PyTorch;", "loads models once"])]
mw = (1180 - 40 - 4 * 14) / 5
for i, (t1, ls) in enumerate(mods):
    x = 220 + i * (mw + 14)
    pal = BRONZE if t1 == "ML gateway" else GREEN
    s.o.append(f'<rect x="{x}" y="440" width="{mw}" height="130" rx="8" fill="#FFFFFF" stroke="{pal["line"]}" stroke-width="1.4"/>')
    s.text(x + 14, 468, t1, 14.5, "700", pal["head"])
    for j, ln in enumerate(ls):
        s.text(x + 14, 494 + j * 19, ln, 12.5, "400", "#2B333A")
s.arrow(480, 300, 480, 357, "JSON over HTTPS  /api/…", lx=492, ly=334)

# data tier
s.box(200, 660, 330, 170, GREY, "Relational database", ["SQLAlchemy models, Alembic", "PostgreSQL in deployment,", "SQLite fallback locally",
                                                         "users, analyses, reports"], tag="STORAGE")
s.box(560, 660, 250, 170, GREY, "Redis (optional)", ["rate-limit counters;", "in-process limiter", "used when absent"], tag="CACHE")
s.box(840, 660, 540, 170, BRONZE, "Machine-learning code (ml/)", ["src/infer.py · Detector (RoBERTa multi-task)", "src/train_meme.py · MemeDetector (CLIP + MLP)",
                                                                  "models/ · weights, meta.json, metrics.json,", "evaluation.json"], tag="MODELS")
gx = 220 + 4 * (mw + 14) + mw / 2
s.arrow(gx, 570, gx, 657)
px = 220 + 3 * (mw + 14) + mw / 2
s.arrow(px, 570, px, 657, dash=True)
s.text(px - 10, 622, "metric files", 12, "400", MUTED, "end", extra='font-style="italic"')
ax_ = 220 + mw / 2
s.arrow(ax_ + 40, 570, 365, 657)
s.arrow(ax_ + 90, 570, 685, 657, dash=True)
s.text(40, 870, "Model scores pass to the interface unchanged; rule-based indicators and template explanations are labelled separately in the UI, API and PDF.",
       12.5, "400", MUTED)
s.save("fig3_system_architecture.svg")
