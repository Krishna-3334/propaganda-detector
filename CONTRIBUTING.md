# Contributing

Thanks for helping improve Propaganda Intelligence.

## Setup
See "Run it locally" in the [README](README.md). Datasets and trained weights are not in the repo
(see [ml/README.md](ml/README.md) to obtain the data and train).

## Workflow
1. Fork or branch from `main` (`feature/<short-name>` or `fix/<short-name>`).
2. Keep changes focused; add or update tests.
3. Run the checks before opening a pull request:

       cd backend  && ../.venv/bin/python -m pytest
       cd frontend && npm test && npm run build

4. Open a pull request using the template. CI must pass.

## Guidelines
* Never commit datasets, model weights, `.env` files or secrets.
* Do not hard-code model scores or metrics; the UI reads them from the evaluation files.
* Use clear commit messages in the imperative mood ("Add span export").
