"""Draw the overall research and development pipeline as an SVG (no plotting libraries needed)."""
import sys
from html import escape

REPORT = "--report" in sys.argv
W, H = 1800, 1010
COLW, GAP, X0 = 262, 30, 40
COLS = [X0 + i * (COLW + GAP) for i in range(6)]
LANE_TEXT = (178, 468)   # y0, y1
LANE_MEME = (492, 782)

TEXT = {"head": "#1F4E79", "fill": "#EEF4FA", "line": "#9DB9D6"}
MEME = {"head": "#8A5410", "fill": "#FCF3E6", "line": "#DDB98A"}
SHARED = {"head": "#2F3B45", "fill": "#F3F4F5", "line": "#B7BEC4"}
INK, MUTED = "#1D2329", "#55606A"
FONT = "Helvetica Neue, Helvetica, Arial, sans-serif"

out = []


def t(x, y, s, size=14, weight="400", fill=INK, anchor="start", style=""):
    out.append(f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" fill="{fill}" '
               f'text-anchor="{anchor}" font-family="{FONT}" {style}>{escape(s)}</text>')


def box(x, y0, y1, pal, tag, title, lines, w=COLW):
    out.append(f'<rect x="{x}" y="{y0}" width="{w}" height="{y1 - y0}" rx="10" fill="{pal["fill"]}" stroke="{pal["line"]}" stroke-width="1.4"/>')
    out.append(f'<rect x="{x}" y="{y0}" width="{w}" height="34" rx="10" fill="{pal["head"]}"/>')
    out.append(f'<rect x="{x}" y="{y0 + 20}" width="{w}" height="14" fill="{pal["head"]}"/>')
    t(x + 14, y0 + 23, tag, 11.5, "700", "#FFFFFF", style='letter-spacing="1.4"')
    t(x + 14, y0 + 60, title, 16.5, "700", pal["head"])
    y = y0 + 86
    for ln in lines:
        if ln == "---":
            out.append(f'<line x1="{x + 14}" y1="{y - 9}" x2="{x + w - 14}" y2="{y - 9}" stroke="{pal["line"]}" stroke-width="1"/>')
            y += 8
            continue
        bold = ln.startswith("**")
        txt = ln.strip("*")
        if txt.startswith("§"):            # a key figure: label left, value right
            label, val = txt[1:].split("|")
            t(x + 14, y, label, 13.5, "400", INK)
            t(x + w - 14, y, val, 15, "700", pal["head"], "end")
        else:
            t(x + 14, y, txt, 13.5, "700" if bold else "400", INK if bold else "#2B333A")
        y += 21


def arrow(x1, y, x2, color="#5B6670"):
    out.append(f'<line x1="{x1}" y1="{y}" x2="{x2 - 9}" y2="{y}" stroke="{color}" stroke-width="2.4"/>')
    out.append(f'<path d="M{x2 - 11},{y - 7} L{x2},{y} L{x2 - 11},{y + 7} Z" fill="{color}"/>')


out.append(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">')
out.append(f'<rect width="{W}" height="{H}" fill="#FFFFFF"/>')
t(X0, 50, "Overall research and development pipeline", 26, "700")
t(X0, 78, "Propaganda Intelligence · sentence-level and meme propaganda detection, from literature review to deployed platform",
  15, "400", MUTED)

# stage headers
stages = ["1 · Review", "2 · Data", "3 · Pre-processing", "4 · Modelling", "5 · Evaluation", "6 · Deployment"]
for x, s in zip(COLS, stages):
    out.append(f'<rect x="{x}" y="112" width="{COLW}" height="40" rx="20" fill="#FFFFFF" stroke="#2F3B45" stroke-width="1.6"/>')
    t(x + COLW / 2, 138, s, 15.5, "700", "#2F3B45", "middle")

# 1 · Review (spans both lanes)
x = COLS[0]
y0, y1 = LANE_TEXT[0], LANE_MEME[1]
box(x, y0, y1, SHARED, "PHASE I", "Literature review", ["Systematic review, PRISMA flow"])
fy = y0 + 122
for label, n, wfrac in [("Identified", "266", 1.0), ("Screened", "244", 0.86), ("Assessed", "44", 0.68), ("Included", "8", 0.5)]:
    bw = (COLW - 28) * wfrac
    bx = x + 14 + ((COLW - 28) - bw) / 2
    out.append(f'<rect x="{bx}" y="{fy}" width="{bw}" height="34" rx="6" fill="#FFFFFF" stroke="#8C969F" stroke-width="1.2"/>')
    t(x + COLW / 2, fy + 22, f"{label}  {n}", 13.5, "700" if label == "Included" else "400", INK, "middle")
    fy += 44
t(x + 14, fy + 2, "259 database records + 7 other", 12, "400", MUTED)
t(x + 14, fy + 18, "sources; 15 duplicates removed", 12, "400", MUTED)
yy = fy + 52
t(x + 14, yy, "What the review fed forward", 13.5, "700"); yy += 23
for ln in ["• Technique taxonomy and gaps", "• Benchmarks: PTC, SemEval-2024", "• Compare with a word baseline","• Measure what the image adds", "• Plan time-split testing"]:
    t(x + 14, yy, ln, 13.5, "400", "#2B333A"); yy += 21

# 2 · Data
box(COLS[1], *LANE_TEXT, TEXT, "TEXT", "PTC corpus", [
    "SemEval-2020 Task 11 news", "Fragment-level labels,", "14 propaganda techniques", "---",
    "**Split by article", "§Train|12,252", "§Validation|1,741", "§Test|2,680"])
box(COLS[1], *LANE_MEME, MEME, "MEME", "SemEval-2024 Task 4", [
    "English memes: image + caption", "---",
    "**2b · propaganda or not", "1,200 train · 150 val · 300 dev", "---",
    "**2a · techniques (22 labels)", "7,000 train · 500 val · 1,000 dev"])

# 3 · Pre-processing
box(COLS[2], *LANE_TEXT, TEXT, "TEXT", "Sentences and spans", [
    "Sentence splitting", "RoBERTa tokenisation", "(up to 160 tokens)", "Fragment offsets → token-level",
    "span labels", "Techniques as multi-hot vectors"])
box(COLS[2], *LANE_MEME, MEME, "MEME", "Image + caption", [
    "Image and typed caption", "paired by meme id", "CLIP image preprocessing,", "caption up to 77 tokens",
    "Embeddings computed once", "and cached", "10% of train held out for", "epoch and threshold choice"])

# 4 · Modelling
box(COLS[3], *LANE_TEXT, TEXT, "TEXT", "Baseline + RoBERTa", [
    "**Baseline", "TF-IDF (1–2 grams)", "+ logistic regression", "---",
    "**RoBERTa-base, multi-task", "① propaganda / not", "② 14 techniques (multi-label)", "③ fragment spans (token level)"])
box(COLS[3], *LANE_MEME, MEME, "MEME", "CLIP + MLP heads", [
    "Frozen CLIP ViT-B/32 encoder", "+ small MLP head per task", "① propaganda / not (2b)", "② 22 techniques (2a)", "---",
    "**Ablation", "caption only · image only ·", "caption + image"])

# 5 · Evaluation
box(COLS[4], *LANE_TEXT, TEXT, "TEXT", "2,680 unseen sentences", [
    "§Sentence F1|0.58", "§Baseline sentence F1|0.46", "§Technique micro-F1|0.29", "§Span F1|0.39", "---",
    "Confusion matrix, ROC and", "precision-recall curves"])
if REPORT:   # report variant: the report describes the meme model as not yet trained, so no scores
    box(COLS[4], *LANE_MEME, MEME, "MEME", "Validation and dev sets", [
        "**Measures", "Propaganda or not (2b):", "accuracy and macro-F1", "Techniques (2a): micro-F1", "---",
        "**Ablation", "caption only · image only ·", "caption + image"])
else:
    box(COLS[4], *LANE_MEME, MEME, "MEME", "Validation and dev sets", [
        "**Propaganda or not (150 memes)", "§Accuracy|79%", "§Macro-F1|0.73",
        "**Techniques (500 memes)", "§Micro-F1|0.52", "---",
        "**Dev check (never used in tuning)", "77% accuracy · micro-F1 0.53"])

# 6 · Deployment (spans both lanes)
box(COLS[5], LANE_TEXT[0], LANE_MEME[1], SHARED, "PHASE II", "Propaganda Intelligence", [
    "Web platform", "---",
    "**Interface", "React + TypeScript app", "Text, Meme and Investigation", "instruments", "History and PDF reports", "---",
    "**Service", "FastAPI with sign-in", "ML gateway loads the trained", "text and meme models", "Performance page reads the", "saved evaluation files", "---",
    "**Storage and hosting", "PostgreSQL (SQLite locally)", "Docker Compose + nginx"])

# arrows between stages
for i in range(5):
    for lane in (LANE_TEXT, LANE_MEME):
        arrow(COLS[i] + COLW + 2, (lane[0] + lane[1]) / 2 + 12, COLS[i + 1] - 2)

# future work band + feedback arrow from evaluation
fy0 = 842
out.append(f'<rect x="{COLS[0]}" y="{fy0}" width="{COLS[5] + COLW - COLS[0]}" height="92" rx="10" fill="#FFFFFF" stroke="#2F3B45" stroke-width="1.4" stroke-dasharray="7 5"/>')
t(COLS[0] + 18, fy0 + 32, "Future work · driven by the evaluation results", 16, "700", "#2F3B45")
t(COLS[0] + 18, fy0 + 62, "Raise technique-level scores  ·  better span localisation  ·  time-split and campaign-aware drift tests  ·  "
  "more platforms and languages  ·  research paper and documented model release", 14, "400", "#2B333A")
ex = COLS[4] + COLW / 2
out.append(f'<line x1="{ex}" y1="{LANE_MEME[1] + 2}" x2="{ex}" y2="{fy0 - 10}" stroke="#5B6670" stroke-width="2.4" stroke-dasharray="6 4"/>')
out.append(f'<path d="M{ex - 7},{fy0 - 12} L{ex},{fy0 - 1} L{ex + 7},{fy0 - 12} Z" fill="#5B6670"/>')
t(ex + 12, LANE_MEME[1] + 36, "results set the next steps", 12.5, "400", MUTED, style='font-style="italic"')

t(X0, H - 28, "All figures are read from the project's saved evaluation files (ml/models/*/metrics.json)." + (
  "" if REPORT else " Meme scores are on the labelled validation and dev files, not the hidden SemEval test set."), 12, "400", MUTED)
out.append("</svg>")

open(sys.argv[1], "w").write("\n".join(out))

