"""PDF report generation (ReportLab). Two report kinds: one investigation, or the model evaluation."""
from __future__ import annotations

import datetime as dt
import io
from typing import Any
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

INK = colors.HexColor("#0C0E11")
MUTED = colors.HexColor("#66625B")
BRONZE = colors.HexColor("#9F7942")
RULE = colors.HexColor("#CDC6B8")

S = {
    "kicker": ParagraphStyle("kicker", fontName="Courier", fontSize=8, textColor=BRONZE, leading=12, spaceAfter=6),
    "title": ParagraphStyle("title", fontName="Times-Roman", fontSize=28, textColor=INK, leading=32, spaceAfter=10),
    "h2": ParagraphStyle("h2", fontName="Courier-Bold", fontSize=8.5, textColor=MUTED, leading=12, spaceBefore=16, spaceAfter=6),
    "body": ParagraphStyle("body", fontName="Helvetica", fontSize=10, textColor=INK, leading=15),
    "quote": ParagraphStyle("quote", fontName="Times-Roman", fontSize=15, textColor=INK, leading=21),
    "small": ParagraphStyle("small", fontName="Helvetica", fontSize=8.5, textColor=MUTED, leading=12),
}


def _table(rows: list[list[Any]], widths: list[float], header: bool = True) -> Table:
    t = Table(rows, colWidths=widths, hAlign="LEFT")
    style = [("FONT", (0, 0), (-1, -1), "Helvetica", 9), ("TEXTCOLOR", (0, 0), (-1, -1), INK),
             ("LINEBELOW", (0, 0), (-1, -1), 0.4, RULE), ("VALIGN", (0, 0), (-1, -1), "TOP"),
             ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5), ("LEFTPADDING", (0, 0), (0, -1), 0)]
    if header:
        style += [("FONT", (0, 0), (-1, 0), "Courier", 7.5), ("TEXTCOLOR", (0, 0), (-1, 0), MUTED), ("LINEBELOW", (0, 0), (-1, 0), 0.8, INK)]
    t.setStyle(TableStyle(style))
    return t


def _footer(canvas, doc) -> None:
    canvas.saveState()
    canvas.setFont("Courier", 7)
    canvas.setFillColor(MUTED)
    canvas.drawString(20 * mm, 12 * mm, "PROPAGANDA INTELLIGENCE  ·  The model flags rhetorical technique, not whether a claim is true.")
    canvas.drawRightString(190 * mm, 12 * mm, f"Page {doc.page}")
    canvas.restoreState()


def _build(story: list[Any], title: str) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm, topMargin=20 * mm, bottomMargin=22 * mm,
                            title=title, author="Propaganda Intelligence")
    doc.build(story, onFirstPage=_footer, onLaterPages=_footer)
    return buf.getvalue()


def _highlight(text: str, spans: list[dict[str, Any]]) -> str:
    """Escape the text and underline the fragments the model marked."""
    out, pos = [], 0
    for sp in sorted(spans, key=lambda s: s["start"]):
        b, e = max(sp["start"], pos), sp["end"]
        if b >= e:
            continue
        out.append(escape(text[pos:b]))
        out.append(f'<u><font color="#9F7942">{escape(text[b:e])}</font></u>')
        pos = e
    out.append(escape(text[pos:]))
    return "".join(out).replace("\n", "<br/>")


def _fmt_date(value: dt.datetime | str | None) -> str:
    if value is None:
        return "—"
    if isinstance(value, str):
        try:
            value = dt.datetime.fromisoformat(value)
        except ValueError:
            return value
    return value.strftime("%d %b %Y, %H:%M UTC")


def investigation_pdf(reference: str, created_at: dt.datetime, analyst: str, result: dict[str, Any]) -> bytes:
    verdict = {"propaganda": "Propaganda", "not_propaganda": "Not propaganda"}.get(result["verdict"], "Not classified")
    model = result.get("model", {})
    story: list[Any] = [Paragraph(f"INVESTIGATION REPORT  ·  {reference}", S["kicker"]), Paragraph(verdict, S["title"]),
                        HRFlowable(width="100%", thickness=0.8, color=INK, spaceAfter=8)]
    meta = [["Analysed", _fmt_date(created_at)], ["Analyst", analyst], ["Model", f"{model.get('name', '—')}  ({model.get('version', '—')})"],
            ["Confidence (highest sentence)", f"{result['confidence']:.3f}"]]
    if result["kind"] == "text":
        st = result["stats"]
        meta += [["Sentences flagged", f"{st['flagged']} of {st['sentences']}"], ["Characters", str(st["characters"])]]
    story.append(_table(meta, [60 * mm, 110 * mm], header=False))

    if result["kind"] == "text":
        story += [Paragraph("ANALYSED TEXT  ·  MODEL-MARKED FRAGMENTS UNDERLINED", S["h2"]), Paragraph(_highlight(result["text"], result["spans"]), S["quote"])]
        story.append(Paragraph("TECHNIQUES  ·  MODEL OUTPUT", S["h2"]))
        if result["techniques"]:
            story.append(_table([["TECHNIQUE", "SCORE", "SENTENCES"]] + [[t["label"], f"{t['score']:.2f}", ", ".join(str(i + 1) for i in t["sentences"])] for t in result["techniques"]],
                                [90 * mm, 30 * mm, 50 * mm]))
        else:
            story.append(Paragraph("No technique reached the technique threshold.", S["body"]))
        story.append(Paragraph("SENTENCE DETAIL  ·  MODEL OUTPUT", S["h2"]))
        rows = [["#", "SENTENCE", "SCORE", "FLAGGED"]]
        for s in result["sentences"]:
            rows.append([str(s["index"] + 1), Paragraph(escape(s["text"]), S["body"]), f"{s['confidence']:.3f}", "Yes" if s["propaganda"] else "No"])
        story.append(_table(rows, [8 * mm, 122 * mm, 20 * mm, 20 * mm]))
        items = result["indicators"]["items"]
        story.append(Paragraph("LINGUISTIC INDICATORS  ·  RULE-BASED, NOT MODEL OUTPUT", S["h2"]))
        if items:
            story.append(_table([["INDICATOR", "COUNT", "EXAMPLES"]] + [[i["label"], str(i["count"]), Paragraph(escape(", ".join(i["examples"])), S["body"])] for i in items],
                                [50 * mm, 20 * mm, 100 * mm]))
        else:
            story.append(Paragraph("None of the tracked wording patterns appear in the text.", S["body"]))
        story.append(Paragraph("EXPLANATION  ·  TEMPLATE WRITTEN FROM THE SCORES", S["h2"]))
        for line in result["explanation"]["lines"]:
            story.append(Paragraph(escape(line), S["body"]))
    else:
        story += [Paragraph("CAPTION", S["h2"]), Paragraph(escape(result.get("caption") or "—"), S["quote"])]
        story.append(Paragraph("PERSUASION TECHNIQUES  ·  MODEL OUTPUT", S["h2"]))
        if result["techniques"]:
            story.append(_table([["TECHNIQUE", "SCORE"]] + [[t["label"], f"{t['score']:.2f}"] for t in result["techniques"]], [120 * mm, 50 * mm]))
        else:
            story.append(Paragraph("No technique reached the threshold.", S["body"]))

    story.append(Paragraph("MODEL LIMITATIONS", S["h2"]))
    for i, lim in enumerate(result.get("limitations", []), 1):
        story.append(Paragraph(f"{i}. {escape(lim)}", S["body"]))
    story += [Spacer(1, 8), Paragraph(f"Generated {_fmt_date(dt.datetime.now(dt.timezone.utc))}.", S["small"])]
    return _build(story, f"Investigation {reference}")


def evaluation_pdf(perf: dict[str, Any]) -> bytes:
    t, b = perf["text"], perf["baseline"]
    story: list[Any] = [Paragraph("MODEL EVALUATION REPORT", S["kicker"]), Paragraph("Text track evaluation", S["title"]),
                        HRFlowable(width="100%", thickness=0.8, color=INK, spaceAfter=8)]
    sizes = t["dataset"]["sizes"] or {}
    story.append(_table([["Model", t["model"]], ["Evaluated", _fmt_date(t["evaluated_at"])], ["Dataset", t["dataset"]["name"]],
                         ["Test split", f"{t['dataset']['split']}  ·  {sizes.get('test', '—')} sentences"],
                         ["Train / validation", f"{sizes.get('train', '—')} / {sizes.get('val', '—')} sentences"]], [45 * mm, 125 * mm], header=False))
    story.append(Paragraph("SENTENCE-LEVEL DETECTION", S["h2"]))
    rows = [["MODEL", "PRECISION", "RECALL", "F1", "ACCURACY"], [t["model"]] + [f"{t['sentence'][k]:.3f}" for k in ("precision", "recall", "f1", "accuracy")]]
    if b:
        rows.append([b["model"]] + [f"{b['sentence'][k]:.3f}" for k in ("precision", "recall", "f1", "accuracy")])
    story.append(_table(rows, [66 * mm, 26 * mm, 26 * mm, 26 * mm, 26 * mm]))
    story.append(Paragraph("TECHNIQUES AND SPANS", S["h2"]))
    rows = [["MODEL", "TECHNIQUE MICRO-F1", "TECHNIQUE MACRO-F1", "SPAN F1"], [t["model"], f"{t['techniques']['micro_f1']:.3f}", f"{t['techniques']['macro_f1']:.3f}", f"{t['spans']['f1']:.3f}"]]
    if b:
        rows.append([b["model"], f"{b['techniques']['micro_f1']:.3f}", f"{b['techniques']['macro_f1']:.3f}", "—"])
    story.append(_table(rows, [66 * mm, 36 * mm, 36 * mm, 32 * mm]))
    cm = t.get("confusion_matrix")
    if cm:
        story.append(Paragraph(f"CONFUSION MATRIX  ·  DECISION THRESHOLD {t['thresholds']['binary']:.2f}", S["h2"]))
        story.append(_table([["", "PREDICTED PROPAGANDA", "PREDICTED NOT"], ["Actual propaganda", str(cm["tp"]), str(cm["fn"])], ["Actual not", str(cm["fp"]), str(cm["tn"])]],
                            [60 * mm, 55 * mm, 55 * mm]))
        if t.get("roc"):
            story.append(Paragraph(f"ROC AUC {t['roc']['auc']:.3f}.  Average precision {t['pr']['average_precision']:.3f}.", S["body"]))
    story.append(Paragraph("F1 BY TECHNIQUE", S["h2"]))
    story.append(_table([["TECHNIQUE", "F1", "BASELINE F1", "TEST SUPPORT"]] +
                        [[r["label"], f"{r['f1']:.2f}", ("—" if r["baseline_f1"] is None else f"{r['baseline_f1']:.2f}"), str(r["support"])] for r in t["per_technique"]],
                        [80 * mm, 25 * mm, 30 * mm, 35 * mm]))
    story += [Spacer(1, 8), Paragraph("All figures are read from the files written by the training and evaluation scripts. "
                                      f"Generated {_fmt_date(dt.datetime.now(dt.timezone.utc))}.", S["small"])]
    return _build(story, "Text track evaluation")
