# ML package — propaganda detection models (Phase-II)

This folder is the original Phase-II project, unchanged in behaviour. Run every command below from inside `ml/`.
The web platform in `backend/` and `frontend/` loads the models trained here; see the README at the repository root.

Implements the pipeline proposed on slide 8 of the Phase-I presentation.

| Stage | What is built |
|---|---|
| Data | PTC (news, fragment-level labels) and SemEval-2024 Task 4 (memes) |
| Representation | RoBERTa encoder for text; frozen CLIP ViT-B/32 for meme image + caption |
| Detection | Sentence-level propaganda / not, multi-label technique, highlighted spans; meme binary + meme techniques |
| Evaluation | F1, micro/macro-F1, character-overlap span F1, unseen-article test set, lexical baseline, shift test |
| Output | Streamlit web app showing label, techniques, confidence and highlighted fragments |

## Files

    src/ptc_data.py      PTC loader (sentences, technique labels, spans; article-level splits)
    src/model.py         shared encoder + binary / technique / span heads
    src/train_text.py    training and evaluation of the text detector
    src/baseline.py      TF-IDF + logistic regression baseline
    src/train_meme.py    CLIP features + MLP head, with text-only / image-only / both ablation
    src/cross_domain.py  news-trained model tested on meme captions
    src/infer.py         inference wrapper used by the app
    src/evaluate.py      confusion matrix, ROC and PR curves for the saved text model (no retraining)
    streamlit_app.py     the original Streamlit demo (kept; superseded by the web platform)
    notebooks/train_colab.ipynb   the whole training run for Google Colab
    tests/make_synthetic.py       tiny fake data + tiny models for an offline smoke test
    requirements.txt              training and demo dependencies
    requirements-inference.txt    what the API needs to run the trained models

## 1. Get the data (both need a free registration)

* **PTC**: the SemEval-2020 Task 11 release is openly available on Zenodo (https://zenodo.org/records/3952415, `datasets-v2.tgz`, CC-BY 4.0). Extracting it gives a `datasets` folder; put it at `data/datasets`. The registered download from https://propaganda.qcri.org/ptc/ also works; the loader accepts both folder layouts.
* **SemEval-2024 Task 4**: register at https://propaganda.math.unipd.it/semeval2024task4/ and download the json files and image folders from your team page into `data/semeval2024/`.

## 2. Train

**Colab (recommended for training):** open `notebooks/train_colab.ipynb` and follow the first cell.

**Laptop, RTX 2050 with 4 GB VRAM:**

    pip install -r requirements.txt        # install the CUDA build of torch from pytorch.org first
    python -m src.baseline   --ptc_dir data/datasets --out models/baseline
    python -m src.train_text --ptc_dir data/datasets --model distilroberta-base --batch_size 8 --grad_accum 2 --max_len 128 --out models/text
    python -m src.train_meme --task binary --train_json <2b train.json> --dev_json <2b val.json> --images data/semeval2024 --out models/meme_binary
    python -m src.train_meme --task techniques --train_json <2a train.json> --dev_json <2a validation.json> --images data/semeval2024 --out models/meme_techniques
    python -m src.cross_domain --model_dir models/text --json <2b val.json>
    python -m src.evaluate   --ptc_dir data/datasets --model_dir models/text      # adds models/text/evaluation.json

On an Apple Silicon Mac the text model trains on the built-in GPU (MPS) automatically; `roberta-base` with the default settings took about 28 minutes on an M4.

`distilroberta-base` with batch 8 and mixed precision is sized for 4 GB. `roberta-base` is better trained on Colab. If you hit an out-of-memory error, lower `--batch_size` to 4 and raise `--grad_accum` to 4.

## 3. Run the original Streamlit demo

    streamlit run streamlit_app.py

The app reads `models/text`, `models/meme_binary`, `models/meme_techniques` and shows their saved scores in the "Model performance" tab. Inference runs on CPU if no GPU is present.

## Smoke test without any data

    python tests/make_synthetic.py /tmp/synth
    python -m src.train_text --ptc_dir /tmp/synth/datasets --model /tmp/synth/tiny_roberta --epochs 15 --lr 1e-3 --out models/text

This only proves the code runs; its scores are meaningless.

## Points to state in the report and viva

1. **Techniques: 14, not 18.** The downloadable PTC (SemEval-2020 release) merges the original 18 techniques into 14 classes. The model predicts those 14.
2. **No chronological split.** PTC and the meme corpus carry no dates, so the time-split test on slide 8 cannot be run on them. It is replaced by (a) a test set of articles never seen in training and (b) a shift test from news to meme captions.
3. **TWEETSPIN is not used.** It is released as tweet IDs that have to be re-downloaded from X.
4. **Meme scores are not the official ones.** Technique results are micro/macro-F1, not the hierarchical F1 of the shared task, and they are measured on the labelled validation/dev file, not the hidden test set. Do not compare them directly with the leaderboard.
5. **Spans are found at sentence level first.** A fragment is highlighted only inside a sentence the model has already flagged.
6. **English only**, and the app's meme tab needs the caption typed in (no OCR).
