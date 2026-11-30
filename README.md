# Propaganda Intelligence

**Understand the narrative. Detect the influence.**

A web platform for sentence-level propaganda detection. Paste a post, comment or article; a fine-tuned
RoBERTa model flags sentences, names the persuasion technique and underlines the fragment. Results are
saved as investigations and can be exported as PDF reports.

Developed as Project Phase-II at the School of Engineering and Sciences, GD Goenka University.

![Text Intelligence screen: paste a post, pick an example and press Analyse](docs/figures/fig10_text_intelligence.png)

**Stack:** RoBERTa (PyTorch, Hugging Face Transformers) · CLIP ViT-B/32 · FastAPI · React + TypeScript + Vite + Tailwind CSS · PostgreSQL / SQLite · Docker Compose

## What is in the repository

| Folder | Contents |
|---|---|
| `frontend/` | React + TypeScript + Vite + Tailwind CSS app (11 screens, responsive from 390 px to 1440 px) |
| `backend/` | FastAPI service: authentication, analysis, history, reports, model metrics |
| `ml/` | The models: data loaders, training, evaluation and inference code, plus the trained weights in `ml/models/` |
| `database/` | Alembic migrations for the PostgreSQL schema |
| `infrastructure/` | Docker Compose stack (PostgreSQL, Redis, API, web) and nginx configuration |
| `docs/` | Architecture, API and deployment notes |

## Run it locally

You need Python 3.11+ and Node 20+. No Docker, PostgreSQL or Redis is needed for a local run: the API
falls back to SQLite and an in-process rate limiter.

    # 1. Python environment (once)
    python3 -m venv .venv
    .venv/bin/pip install -r ml/requirements.txt -r backend/requirements-dev.txt

    # 2. API on http://127.0.0.1:8000  (docs at /api/docs)
    cd backend && ../.venv/bin/uvicorn app.main:app --port 8000

    # 3. Web app on http://localhost:5173  (in a second terminal)
    cd frontend && npm install && npm run dev

Open http://localhost:5173, choose **Request access** and create an account. The first account on a
fresh installation is the administrator.

If port 8000 is taken, start the API on another port and tell the web app:
`VITE_API_PROXY=http://127.0.0.1:8010 npm run dev`.

The text model must exist in `ml/models/text`. To train it, see [ml/README.md](ml/README.md).

## What works, and what does not yet

* **Text Intelligence** runs the trained `roberta-base` model. Scores are shown exactly as the model returns them.
* **Meme Intelligence** has the full upload flow and API, but **no meme model is trained**, so it shows a
  labelled "model not trained" state and never a verdict. Training needs the SemEval-2024 Task 4 data.
* **Model Performance** reads the files written by the training and evaluation scripts. Nothing is hard-coded.
* Linguistic indicators are rule-based word counts, and the written explanation is a template filled from
  the scores. Both are labelled as such in the interface, the API and the PDF reports.

## Tests

    cd backend  && ../.venv/bin/python -m pytest      # API, auth, validation, real-model checks
    cd frontend && npm test                           # component and client tests (Vitest)
    cd frontend && npm run e2e                        # browser tests against the running app (Playwright)

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/API.md](docs/API.md), [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Contributing and licence

Contributions are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md). Released under the [MIT License](LICENSE).
