"""Streamlit demo.   streamlit run app.py

Reads trained models from ./models (text, meme_binary, meme_techniques).
"""
import html
import json
import os

import streamlit as st

MODELS = os.environ.get("MODELS_DIR", os.path.join(os.path.dirname(os.path.abspath(__file__)), "models"))
TEXT_DIR = os.path.join(MODELS, "text")
MEME_DIRS = [os.path.join(MODELS, "meme_binary"), os.path.join(MODELS, "meme_techniques")]

st.set_page_config(page_title="Propaganda Detector", page_icon="🔎", layout="wide")


@st.cache_resource(show_spinner="Loading text model…")
def text_detector():
    from src.infer import Detector
    return Detector(TEXT_DIR)


@st.cache_resource(show_spinner="Loading meme model…")
def meme_detector():
    from src.train_meme import MemeDetector
    return MemeDetector(MEME_DIRS)


def pretty(name):
    return name.replace("_", " ").replace(",", " / ")


def highlight(text, spans):
    out, pos = [], 0
    for b, e in sorted(spans):
        b = max(b, pos)
        if b >= e:
            continue
        out.append(html.escape(text[pos:b]))
        out.append(f"<mark style='background:#ffd54f;padding:1px 3px;border-radius:3px'>{html.escape(text[b:e])}</mark>")
        pos = e
    out.append(html.escape(text[pos:]))
    return "".join(out).replace("\n", "<br>")


def load_json(path):
    if os.path.exists(path):
        with open(path) as f:
            return json.load(f)
    return None


st.title("Propaganda Detection on Social Media")
st.caption("Project Phase-II working model · School of Engineering and Sciences, GD Goenka University")

tab_text, tab_meme, tab_eval = st.tabs(["Text / post", "Meme (image + caption)", "Model performance"])

with tab_text:
    if not os.path.exists(os.path.join(TEXT_DIR, "meta.json")):
        st.warning("No trained text model found in `models/text`. Train it first (see README).")
    else:
        examples = {
            "— choose an example —": "",
            "Loaded post": "These corrupt elites are destroying our great nation. Either you stand with us or you stand with the enemy!",
            "Neutral post": "The city council will meet on Tuesday to discuss the new bus routes. The agenda is available online.",
        }
        pick = st.selectbox("Example", list(examples))
        text = st.text_area("Paste a post, comment or paragraph", value=examples[pick], height=160)
        if st.button("Analyse", type="primary", key="go_text") and text.strip():
            res = text_detector().predict(text)
            c1, c2, c3 = st.columns(3)
            c1.metric("Verdict", "Propaganda" if res["propaganda"] else "Not propaganda")
            c2.metric("Confidence (highest sentence)", f"{res['confidence']:.0%}")
            flagged = [s for s in res["sentences"] if s["propaganda"]]
            c3.metric("Flagged sentences", f"{len(flagged)} / {len(res['sentences'])}")
            st.subheader("Highlighted fragments")
            spans = [sp for s in res["sentences"] for sp in s["spans"]]
            st.markdown(f"<div style='line-height:1.9;font-size:1.05rem'>{highlight(text, spans)}</div>", unsafe_allow_html=True)
            techs = {}
            for s in flagged:
                for t in s["techniques"]:
                    techs[t["name"]] = max(techs.get(t["name"], 0), t["score"])
            st.subheader("Techniques detected")
            if techs:
                for n, sc in sorted(techs.items(), key=lambda x: -x[1]):
                    st.progress(min(1.0, sc), text=f"{pretty(n)} — {sc:.0%}")
            else:
                st.write("None above threshold.")
            with st.expander("Sentence-by-sentence detail"):
                st.dataframe([{"sentence": s["sentence"], "propaganda": s["propaganda"], "confidence": round(s["confidence"], 3),
                               "techniques": ", ".join(pretty(t["name"]) for t in s["techniques"])} for s in res["sentences"]],
                             )
            st.caption("The model was trained on English news sentences (PTC). It flags rhetorical technique, not whether a claim is true.")

with tab_meme:
    if not any(os.path.exists(os.path.join(d, "meta.json")) for d in MEME_DIRS):
        st.warning("No trained meme model found in `models/meme_binary` or `models/meme_techniques`. Train it first (see README).")
    else:
        up = st.file_uploader("Upload a meme image", type=["png", "jpg", "jpeg", "webp"])
        caption = st.text_area("Text written on the meme (type it in)", height=90)
        if up is not None:
            from PIL import Image
            img = Image.open(up)
            left, right = st.columns([1, 1])
            left.image(img)
            if right.button("Analyse meme", type="primary", key="go_meme"):
                res = meme_detector().predict(img, caption)
                if "propaganda" in res:
                    right.metric("Verdict", "Propagandistic" if res["propaganda"] else "Not propagandistic")
                    right.metric("Confidence", f"{res['confidence']:.0%}")
                if "techniques" in res:
                    right.subheader("Persuasion techniques")
                    if res["techniques"]:
                        for t in res["techniques"]:
                            right.progress(min(1.0, t["score"]), text=f"{t['name']} — {t['score']:.0%}")
                    else:
                        right.write("None above threshold.")

with tab_eval:
    st.write("Scores written by the training scripts. Each is measured on data the model did not see in training.")
    m = load_json(os.path.join(TEXT_DIR, "metrics.json"))
    b = load_json(os.path.join(MODELS, "baseline", "metrics.json"))
    if m:
        t = m["test"]
        rows = [{"model": m.get("base_model", "transformer"), "sentence F1": t["binary"]["f1"], "technique micro-F1": t["techniques"]["micro_f1"],
                 "technique macro-F1": t["techniques"]["macro_f1"], "span F1": t["spans"]["f1"]}]
        if b:
            rows.append({"model": "TF-IDF + logistic regression", "sentence F1": b["binary"]["f1"],
                         "technique micro-F1": b["techniques"]["micro_f1"], "technique macro-F1": b["techniques"]["macro_f1"], "span F1": None})
        st.subheader("Text track — PTC, unseen articles")
        st.dataframe(rows)
        st.bar_chart({pretty(k): v for k, v in t["techniques"]["per_label_f1"].items()}, horizontal=True)
    cd = load_json(os.path.join(TEXT_DIR, "cross_domain.json"))
    if cd:
        st.subheader("Shift test — news-trained model on meme text")
        st.dataframe([{"setting": "threshold tuned on news", **cd["news_threshold"]},
                      {"setting": "threshold re-tuned on memes (upper bound)", **cd["oracle_threshold"]}])
    for d, title, key in [(MEME_DIRS[0], "Meme track — binary (subtask 2b)", "macro_f1"), (MEME_DIRS[1], "Meme track — techniques (subtask 2a)", "micro_f1")]:
        mm = load_json(os.path.join(d, "metrics.json"))
        if mm:
            st.subheader(title)
            st.dataframe([{"input": k, key: mm[k][key]} for k in ("text", "image", "both")])
    if not (m or b):
        st.info("No metrics yet. They appear here after training.")
