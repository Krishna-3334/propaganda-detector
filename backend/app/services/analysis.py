"""Turn raw detector output into the stored investigation record.

Three kinds of content end up in a result and they are kept apart on purpose:

* `sentences`, `spans`, `techniques`, `verdict`, `confidence` - model output, untouched.
* `indicators` - rule-based counts over the wording (`source: "rule_based"`). Not model output.
* `explanation` - sentences assembled from the two above by a template (`source: "template"`).
"""
from __future__ import annotations

import re
from typing import Any

TECHNIQUE_LABELS = {
    "Appeal_to_Authority": "Appeal to authority",
    "Appeal_to_fear-prejudice": "Appeal to fear / prejudice",
    "Bandwagon,Reductio_ad_hitlerum": "Bandwagon, reductio ad Hitlerum",
    "Black-and-White_Fallacy": "Black-and-white fallacy",
    "Causal_Oversimplification": "Causal oversimplification",
    "Doubt": "Doubt",
    "Exaggeration,Minimisation": "Exaggeration, minimisation",
    "Flag-Waving": "Flag-waving",
    "Loaded_Language": "Loaded language",
    "Name_Calling,Labeling": "Name calling, labelling",
    "Repetition": "Repetition",
    "Slogans": "Slogans",
    "Thought-terminating_Cliches": "Thought-terminating clichés",
    "Whataboutism,Straw_Men,Red_Herring": "Whataboutism, straw men, red herring",
}

LIMITATIONS = [
    "Trained on English news sentences (PTC), so social-media phrasing is out of domain.",
    "Rare techniques are often missed: several of the fourteen score 0.00 F1 on the test set.",
    "It flags rhetorical technique, not whether a claim is true.",
    "Each sentence is read on its own and cut at the model's maximum token length.",
]


def technique_label(name: str) -> str:
    return TECHNIQUE_LABELS.get(name, name.replace("_", " ").replace(",", ", "))


# ---- rule-based linguistic indicators (not model output) -------------------
_INDICATORS: list[tuple[str, str, str, re.Pattern[str]]] = [
    ("direct_address", "Direct address", "Second-person words that speak to the reader.",
     re.compile(r"\b(you|your|yours|yourself|yourselves)\b", re.I)),
    ("us_them", "Us and them", "First-person plural set against a third-person group.",
     re.compile(r"\b(we|us|our|ours|they|them|their|theirs)\b", re.I)),
    ("absolutes", "Absolutes", "Words that leave no exceptions.",
     re.compile(r"\b(always|never|every|everyone|everything|everybody|nothing|nobody|no one|all|none|only|totally|completely|entirely|again and again)\b", re.I)),
    ("intensifiers", "Intensifiers", "Words that raise the emotional temperature.",
     re.compile(r"\b(very|extremely|utterly|absolutely|incredibly|so-called|radical|massive|huge|terrible|horrible|disgusting|shocking|outrageous|evil|corrupt|dangerous|disaster|catastrophe|destroy\w*|traitors?|enem(?:y|ies)|threat\w*)\b", re.I)),
    ("urgency", "Urgency", "Calls to act now or warnings that time is running out.",
     re.compile(r"\b(now|immediately|urgent\w*|before it is too late|before it's too late|wake up|act now|last chance|must|hurry|right now)\b", re.I)),
    ("exclamation", "Exclamation", "Exclamation marks.", re.compile(r"!+")),
    ("capitals", "Capitalised words", "Words written entirely in capitals (three letters or more).",
     re.compile(r"\b[A-Z]{3,}\b")),
]


def linguistic_indicators(text: str) -> dict[str, Any]:
    items = []
    for key, label, description, pattern in _INDICATORS:
        hits = [m.group(0) for m in pattern.finditer(text)]
        if not hits:
            continue
        seen: list[str] = []
        for h in hits:
            norm = h if key in ("capitals", "exclamation") else h.lower()
            if norm not in seen:
                seen.append(norm)
        items.append({"key": key, "label": label, "description": description, "count": len(hits), "examples": seen[:6]})
    return {"source": "rule_based", "note": "Counts of surface wording. These are not model outputs.", "items": items}


# ---- template explanation ---------------------------------------------------
def _explanation(result: dict[str, Any], thresholds: dict[str, float]) -> dict[str, Any]:
    n, flagged = result["stats"]["sentences"], result["stats"]["flagged"]
    thr = thresholds["binary"]
    lines: list[str] = []
    if n == 0:
        lines.append("No sentence could be read from the input.")
    elif flagged == 0:
        lines.append(f"None of the {n} sentence{'s' if n != 1 else ''} reached the {thr:.2f} decision threshold. "
                     f"The highest sentence score was {result['confidence']:.3f}.")
    else:
        lines.append(f"{flagged} of {n} sentence{'s' if n != 1 else ''} scored at or above the {thr:.2f} decision threshold. "
                     f"The highest sentence score was {result['confidence']:.3f}.")
        techs = result["techniques"]
        if techs:
            named = ", ".join(f"{t['label'].lower()} ({t['score']:.2f})" for t in techs[:4])
            lines.append(f"Techniques at or above the {thresholds['tech']:.2f} technique threshold: {named}.")
        else:
            lines.append(f"No single technique reached the {thresholds['tech']:.2f} technique threshold, so none is named.")
        if result["spans"]:
            lines.append(f"{len(result['spans'])} fragment{'s are' if len(result['spans']) != 1 else ' is'} highlighted where token scores passed {thresholds['span']:.2f}.")
    return {"source": "template", "note": "Written from the model scores by a fixed template. It adds no new judgement.", "lines": lines}


def build_text_result(text: str, raw: dict[str, Any], info: dict[str, Any], duration_ms: int) -> dict[str, Any]:
    """Shape `Detector.predict` output for storage and the API. Scores are passed through unchanged."""
    sentences, spans, tech_best = [], [], {}
    for i, s in enumerate(raw["sentences"]):
        start = int(s["start"])
        sent_spans = [{"start": int(b), "end": int(e), "text": text[int(b):int(e)]} for b, e in s["spans"]]
        techs = [{"name": t["name"], "label": technique_label(t["name"]), "score": float(t["score"])} for t in s["techniques"]]
        sentences.append({"index": i, "text": s["sentence"], "start": start, "end": start + len(s["sentence"]),
                          "propaganda": bool(s["propaganda"]), "confidence": float(s["confidence"]),
                          "techniques": techs, "spans": sent_spans})
        spans.extend(sent_spans)
        for t in techs:
            cur = tech_best.get(t["name"])
            if cur is None:
                tech_best[t["name"]] = {**t, "sentences": [i]}
            else:
                cur["score"] = max(cur["score"], t["score"])
                cur["sentences"].append(i)
    result: dict[str, Any] = {
        "kind": "text",
        "verdict": "propaganda" if raw["propaganda"] else "not_propaganda",
        "confidence": float(raw["confidence"]),
        "text": text,
        "sentences": sentences,
        "spans": sorted(spans, key=lambda x: x["start"]),
        "techniques": sorted(tech_best.values(), key=lambda t: -t["score"]),
        "stats": {"characters": len(text), "sentences": len(sentences), "flagged": sum(1 for s in sentences if s["propaganda"])},
        "model": {"name": info["name"], "version": info["version"], "thresholds": info["thresholds"],
                  "max_len": info["max_len"], "device": info.get("device")},
        "duration_ms": duration_ms,
        "indicators": linguistic_indicators(text),
        "limitations": LIMITATIONS,
    }
    result["explanation"] = _explanation(result, info["thresholds"])
    return result


def build_meme_result(caption: str, raw: dict[str, Any], info: dict[str, Any], duration_ms: int, image_meta: dict[str, Any]) -> dict[str, Any]:
    has_binary = "propaganda" in raw
    return {
        "kind": "meme",
        "verdict": ("propaganda" if raw.get("propaganda") else "not_propaganda") if has_binary else "not_classified",
        "confidence": float(raw.get("confidence", 0.0)),
        "caption": caption,
        "image": image_meta,
        "techniques": [{"name": t["name"], "label": t["name"], "score": float(t["score"])} for t in raw.get("techniques", [])],
        "tasks": info.get("tasks", []),
        "model": {"name": info["name"], "version": info["version"]},
        "duration_ms": duration_ms,
        "limitations": ["Image and caption are embedded with a frozen CLIP model; the head was trained on SemEval-2024 Task 4 memes.",
                        "It flags persuasion technique, not whether a claim is true."],
    }


def excerpt(text: str, limit: int = 140) -> str:
    t = " ".join(text.split())
    return t if len(t) <= limit else t[: limit - 1].rstrip() + "…"
