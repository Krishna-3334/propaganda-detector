"""Figures 4-8 of the report, drawn only from the saved evaluation files.

    python make_result_figs.py <out_dir>
"""
import json
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
MODELS = ROOT / "ml" / "models"
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent)
OUT.mkdir(parents=True, exist_ok=True)

m = json.loads((MODELS / "text" / "metrics.json").read_text())
ev = json.loads((MODELS / "text" / "evaluation.json").read_text())
base = json.loads((MODELS / "baseline" / "metrics.json").read_text())

BLUE, BRONZE, GREY, INK, MUTED = "#1F4E79", "#B07A2A", "#8C969F", "#1D2329", "#55606A"
plt.rcParams.update({
    "font.family": "sans-serif", "font.sans-serif": ["Helvetica Neue", "Helvetica", "Arial", "DejaVu Sans"],
    "font.size": 10, "axes.edgecolor": "#B7BEC4", "axes.labelcolor": INK, "xtick.color": MUTED, "ytick.color": MUTED,
    "axes.spines.top": False, "axes.spines.right": False, "axes.titleweight": "bold", "axes.titlesize": 11,
    "axes.titlecolor": INK, "legend.frameon": False, "savefig.dpi": 300, "savefig.bbox": "tight",
})

NAMES = {  # PTC label -> name used in the report (Table 4 / Table 8)
    "Appeal_to_Authority": "Appeal to authority", "Appeal_to_fear-prejudice": "Appeal to fear / prejudice",
    "Bandwagon,Reductio_ad_hitlerum": "Bandwagon, reductio ad Hitlerum", "Black-and-White_Fallacy": "Black-and-white fallacy",
    "Causal_Oversimplification": "Causal oversimplification", "Doubt": "Doubt",
    "Exaggeration,Minimisation": "Exaggeration, minimisation", "Flag-Waving": "Flag-waving", "Loaded_Language": "Loaded language",
    "Name_Calling,Labeling": "Name calling, labelling", "Repetition": "Repetition", "Slogans": "Slogans",
    "Thought-terminating_Cliches": "Thought-terminating clichés",
    "Whataboutism,Straw_Men,Red_Herring": "Whataboutism, straw men, red herring",
}


def save(fig, name):
    fig.savefig(OUT / name)
    plt.close(fig)
    print("wrote", OUT / name)


# ---- Figure 4: training loss and validation scores by epoch
h = m["history"]
ep = [r["epoch"] for r in h]
fig, (a, b) = plt.subplots(1, 2, figsize=(6.5, 2.7), gridspec_kw={"wspace": 0.32})
a.plot(ep, [r["train_loss"] for r in h], color=BLUE, marker="o", lw=2)
a.set(title="(a) Training loss", xlabel="Epoch", ylabel="Loss", xticks=ep)
for x, y in zip(ep, [r["train_loss"] for r in h]):
    a.annotate(f"{y:.2f}", (x, y), textcoords="offset points", xytext=(0, 7), ha="center", fontsize=8, color=MUTED)
series = [("Sentence F1", lambda r: r["val"]["binary"]["f1"], BLUE, "-"),
          ("Span F1", lambda r: r["val"]["spans"]["f1"], BRONZE, "-"),
          ("Technique micro-F1", lambda r: r["val"]["techniques"]["micro_f1"], BLUE, "--"),
          ("Technique macro-F1", lambda r: r["val"]["techniques"]["macro_f1"], BRONZE, "--")]
for label, f, c, ls in series:
    b.plot(ep, [f(r) for r in h], color=c, ls=ls, marker="o", ms=4, lw=1.8, label=label)
b.set(title="(b) Validation scores", xlabel="Epoch", ylabel="Score", xticks=ep, ylim=(0, 0.7))
fig.legend(*b.get_legend_handles_labels(), loc="lower center", bbox_to_anchor=(0.5, -0.2), ncols=4, fontsize=8)
save(fig, "fig4_training_by_epoch.png")

# ---- Figure 5: test-set comparison, RoBERTa vs baseline
t, bb = m["test"], base
rows = [("Sentence\nprecision", t["binary"]["precision"], bb["binary"]["precision"]),
        ("Sentence\nrecall", t["binary"]["recall"], bb["binary"]["recall"]),
        ("Sentence\nF1", t["binary"]["f1"], bb["binary"]["f1"]),
        ("Accuracy", t["binary"]["accuracy"], bb["binary"]["accuracy"]),
        ("Technique\nmicro-F1", t["techniques"]["micro_f1"], bb["techniques"]["micro_f1"]),
        ("Technique\nmacro-F1", t["techniques"]["macro_f1"], bb["techniques"]["macro_f1"]),
        ("Span F1", t["spans"]["f1"], None)]
fig, ax = plt.subplots(figsize=(6.5, 3.0))
w = 0.38
for i, (lab, r, bl) in enumerate(rows):
    ax.bar(i - w / 2, r, w, color=BLUE, label="RoBERTa multi-task" if i == 0 else None)
    ax.text(i - w / 2, r + 0.012, f"{r:.3f}", ha="center", va="bottom", fontsize=7.5, color=INK)
    if bl is not None:
        ax.bar(i + w / 2, bl, w, color=GREY, label="TF-IDF + LR baseline" if i == 0 else None)
        ax.text(i + w / 2, bl + 0.012, f"{bl:.3f}", ha="center", va="bottom", fontsize=7.5, color=MUTED)
    else:
        ax.text(i + w / 2, 0.02, "n/a", ha="center", va="bottom", fontsize=7.5, color=MUTED)
ax.set_xticks(range(len(rows)), [r[0] for r in rows], fontsize=8.5)
ax.set(ylabel="Score", ylim=(0, 0.85))
ax.legend(loc="lower center", bbox_to_anchor=(0.5, 1.0), fontsize=8.5, ncols=2)
ax.yaxis.grid(True, color="#E6E9EC", lw=0.8)
ax.set_axisbelow(True)
save(fig, "fig5_test_comparison.png")

# ---- Figure 6: confusion matrix
cm = ev["confusion_matrix"]
grid = [[cm["tn"], cm["fp"]], [cm["fn"], cm["tp"]]]
fig, ax = plt.subplots(figsize=(3.6, 3.1))
ax.imshow([[v / sum(row) for v in row] for row in grid], cmap="Blues", vmin=0, vmax=1)
for i in range(2):
    for j in range(2):
        v = grid[i][j]
        share = v / sum(grid[i])
        ax.text(j, i, f"{v:,}\n({share:.0%} of row)", ha="center", va="center", fontsize=10,
                color="white" if share > 0.55 else INK, fontweight="bold")
ax.set_xticks([0, 1], ["Not propaganda", "Propaganda"])
ax.set_yticks([0, 1], ["Not propaganda", "Propaganda"])
ax.set_xlabel("Predicted")
ax.set_ylabel("Annotated (gold)")
for s in ax.spines.values():
    s.set_visible(False)
ax.tick_params(length=0)
ax.set_title(f"{ev['n_sentences']:,} test sentences, threshold {ev['threshold']:.2f}", fontsize=9, fontweight="normal", color=MUTED)
save(fig, "fig6_confusion_matrix.png")

# ---- Figure 7: ROC and precision-recall curves
roc, pr = ev["roc"], ev["pr"]
chance = ev["n_positive"] / ev["n_sentences"]
fig, (a, b) = plt.subplots(1, 2, figsize=(6.5, 3.0), gridspec_kw={"wspace": 0.3})
a.plot([p["x"] for p in roc["points"]], [p["y"] for p in roc["points"]], color=BLUE, lw=2, label=f"RoBERTa (AUC {roc['auc']:.3f})")
a.plot([0, 1], [0, 1], color=GREY, ls="--", lw=1, label="Chance (AUC 0.500)")
a.set(title="(a) ROC curve", xlabel="False-positive rate", ylabel="True-positive rate", xlim=(0, 1), ylim=(0, 1.01))
a.legend(loc="lower right", fontsize=8)
prp = sorted(pr["points"], key=lambda p: p["x"])
b.plot([p["x"] for p in prp], [p["y"] for p in prp], color=BLUE, lw=2, label=f"RoBERTa (AP {pr['average_precision']:.3f})")
b.axhline(chance, color=GREY, ls="--", lw=1, label=f"Chance ({chance:.3f})")
b.set(title="(b) Precision-recall curve", xlabel="Recall", ylabel="Precision", xlim=(0, 1), ylim=(0, 1.01))
b.legend(loc="upper right", fontsize=8)
for ax in (a, b):
    ax.grid(True, color="#E6E9EC", lw=0.8)
    ax.set_axisbelow(True)
save(fig, "fig7_roc_pr.png")

# ---- Figure 8: per-technique F1, RoBERTa vs baseline (ordered as Table 8)
mf, bf = t["techniques"]["per_label_f1"], bb["techniques"]["per_label_f1"]
sup = t["techniques"]["support"]
labels = list(NAMES)
fig, ax = plt.subplots(figsize=(6.5, 5.2))
y = list(range(len(labels)))[::-1]
hgt = 0.38
for yi, lab in zip(y, labels):
    ax.barh(yi + hgt / 2, mf[lab], hgt, color=BLUE, label="RoBERTa multi-task" if lab == labels[0] else None)
    ax.barh(yi - hgt / 2, bf[lab], hgt, color=GREY, label="TF-IDF + LR baseline" if lab == labels[0] else None)
    ax.text(mf[lab] + 0.006, yi + hgt / 2, f"{mf[lab]:.2f}", va="center", fontsize=7, color=INK)
    ax.text(bf[lab] + 0.006, yi - hgt / 2, f"{bf[lab]:.2f}", va="center", fontsize=7, color=MUTED)
ax.set_yticks(y, [f"{NAMES[l]} ({sup[l]})" for l in labels], fontsize=8)
ax.set(xlabel="F1 on the test set (support in brackets)", xlim=(0, 0.55))
ax.legend(loc="lower right", fontsize=8.5)
ax.xaxis.grid(True, color="#E6E9EC", lw=0.8)
ax.set_axisbelow(True)
save(fig, "fig8_per_technique_f1.png")
