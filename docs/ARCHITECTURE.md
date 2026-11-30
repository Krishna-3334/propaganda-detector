# Architecture

## 1. Assessment of the project as found

| Area | What existed | Consequence for the platform |
|---|---|---|
| Models | A multi-task detector (`src/model.py`): one RoBERTa encoder with three heads, for sentence-level propaganda (binary), 14 techniques (multi-label) and fragment spans (token level). Trained weights in `models/text` with tuned thresholds in `meta.json`. | Used as is. Nothing was retrained or replaced. |
| Baseline | TF-IDF + logistic regression in `models/baseline`. | Shown as the comparison row on the Performance page. |
| Meme track | Training and inference code (`src/train_meme.py`: frozen CLIP ViT-B/32 embeddings + an MLP head). **No trained weights and no data.** | The upload flow and API are built; the endpoint returns `503 model_unavailable` and the page shows a labelled unavailable state. No prediction is ever shown. |
| Inference | `src/infer.py`: `Detector.predict(text)` splits sentences, scores them and returns character offsets. | Called directly by the API through a thin gateway. |
| Metrics | `metrics.json` held precision, recall, F1, accuracy, per-technique F1 and span F1. No confusion matrix, no ROC. | Added `src/evaluate.py`, which re-runs the saved model on the same held-out split and writes `evaluation.json`. |
| Interface | A single-file Streamlit demo (`app.py`). | Kept as `ml/streamlit_app.py`. Superseded by the web app. |
| Persistence, accounts, API | None. | Built new. |

The design reference is the Figma file `VUPjNHS9Tf3CBk66aPOA6v`. Its tokens (25 primitive colours, the
type scale, spacing and radii) are reproduced in `frontend/src/index.css`, and its components and eleven
desktop screens are reproduced in React. The file contained no tablet or mobile frames, so the 768 px and
390 px layouts were designed in code.

## 2. System overview

```
Browser ──► nginx (static frontend) ──► /api ──► FastAPI ──► PostgreSQL   (users, analyses, reports)
                                                   │   └───► Redis        (rate-limit counters, optional)
                                                   └───► ML gateway ──► ml/src (Detector, MemeDetector) ──► ml/models
```

### Frontend (`frontend/`)

React 18, TypeScript, Vite, Tailwind CSS 4, Framer Motion, Recharts, lucide-react, React Router, TanStack Query.

```
src/
  lib/            api.ts (the only place that calls fetch), types.ts (mirrors the API), util.ts (formatting, preferences)
  components/ui/  primitives.tsx (Button, Tag, Input, Tabs, Panel, Metric…), data.tsx (ScoreBar, Ring, Highlighted, chart helpers), brand.tsx (Logo, Network, Modal)
  components/layout/AppShell.tsx   sidebar, top bar, mobile bottom navigation and menu
  features/<name>/                 one folder per screen: landing, auth, dashboard, text, meme, investigation, history, performance, reports, profile, settings
```

* **Server state** lives in TanStack Query; mutations invalidate the `history`, `overview` and `reports` keys.
* **Authentication**: a bearer token in `localStorage`, attached by `api.ts`. A `401` clears it and returns the user to sign-in. `RequireAuth` guards everything under `/app`.
* **Display preferences** (highlighting, sentence detail, explanation, reduced motion, collapsed sidebar) are stored per browser and applied by the result views.
* **Responsive behaviour**: full sidebar from 1024 px (collapsible to an icon rail); icon rail that expands as an overlay from 768 px; bottom navigation plus a full-screen menu below 768 px. Tables become stacked rows on mobile. Display type scales fluidly with `clamp()`.
* **Motion** is restrained: page transitions, scroll reveals on the landing page, bar and ring entrances. It follows the operating system's reduced-motion setting, and Settings can force it off.

### Backend (`backend/`)

```
app/
  main.py                 app factory, CORS, access log, security headers
  core/                   config.py (PI_* environment variables), security.py (Argon2id, JWT), ratelimit.py
  db/                     session.py, models.py (User, Analysis, Report)
  schemas.py              request and response models
  api/deps.py             current_user, require_admin
  api/routes/             auth.py, analysis.py, misc.py (models, reports, dashboard)
  services/
    inference.py          gateway to ml/: lazy load, one lock per model, ModelUnavailable
    analysis.py           shapes Detector output; rule-based indicators; template explanation
    performance.py        reads the metric files in ml/models
    reports.py            PDF generation (ReportLab)
```

### ML (`ml/`)

Unchanged apart from three additions: the loader accepts the public Zenodo folder layout, training and
inference use Apple's MPS device when present, and `src/evaluate.py` is new. The API imports `src.infer`
and `src.train_meme` only inside `services/inference.py`; no route touches PyTorch.

## 3. Decisions worth knowing

**Model output is never altered.** `services/analysis.py` copies scores, spans and techniques from
`Detector.predict` and adds two clearly separated layers: `indicators` (`source: "rule_based"`, regular
expression counts of wording) and `explanation` (`source: "template"`, sentences assembled from the
scores). The interface, the API and the PDF label each block with its source.

**Inference is synchronous.** A request takes tens of milliseconds on a GPU and around a second on a CPU
for a typical post, and the text limit is 20,000 characters. A task queue would add moving parts without
changing what the user sees, so Celery is not used. If long documents or batch uploads are added later,
that is the point to introduce a queue; Redis is already in the stack.

**One worker per container.** Each process holds its own copy of the model (about 500 MB). Scale with
replicas and set `PI_REDIS_URL` so rate limits are shared.

**Records are private.** Every query filters by the signed-in user, and another user's record returns
`404`, not `403`, so identifiers cannot be probed.

**Roles.** The first account on a fresh installation is `admin`; later accounts are `analyst`. The
`require_admin` dependency exists for administrative endpoints; none ship yet, so the two roles
currently see the same screens.

**Metrics come from files.** `/models/performance` returns `null` for any section whose file is missing.
The landing page reads its headline figures from the public `/models/summary` endpoint.

## 4. Migration from the original layout

| Before | After |
|---|---|
| `src/` | `ml/src/` |
| `models/`, `data/`, `notebooks/` | `ml/models/`, `ml/data/`, `ml/notebooks/` |
| `tests/make_synthetic.py` | `ml/tests/make_synthetic.py` |
| `app.py` | `ml/streamlit_app.py` |
| `requirements.txt` | `ml/requirements.txt` (plus `ml/requirements-inference.txt`) |
| `README.md` | `ml/README.md`; the root README now describes the platform |

Training commands are the same, run from inside `ml/`.

## 5. Milestones

| # | Milestone | State |
|---|---|---|
| 1 | Audit, restructure, evaluation script | Done |
| 2 | API: auth, text analysis, history, reports, metrics, dashboard | Done, tested |
| 3 | Design tokens, component layer, eleven screens | Done |
| 4 | Responsive layouts at 1440, 1280, 768 and 390 | Done, checked for overflow by test |
| 5 | Tests: pytest, Vitest, Playwright | Done |
| 6 | Docker, Compose, nginx, migrations | Written. **Not run**: the development machine had no Docker, PostgreSQL or Redis |
| 7 | Meme model | Open: needs the SemEval-2024 Task 4 data, then `python -m src.train_meme` |
| 8 | First deployment | Open: build the images, run the stack, verify against PostgreSQL and Redis |
