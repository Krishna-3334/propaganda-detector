"""Gateway between the API and the ML package in `ml/`.

The API never touches PyTorch directly. It asks this module for a prediction and
gets back plain dictionaries produced by the existing `src.infer.Detector`
(text) and `src.train_meme.MemeDetector` (memes). Models are loaded lazily, once
per process, and inference is serialised with a lock because one model instance
is shared by all request threads.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import logging
import sys
import threading
import time
from pathlib import Path
from typing import Any

from ..core.config import get_settings

log = logging.getLogger("pi.inference")


class ModelUnavailable(RuntimeError):
    """Raised when a model has not been trained or cannot be loaded."""


def _ensure_ml_on_path() -> None:
    ml_dir = str(get_settings().ml_dir)
    if ml_dir not in sys.path:
        sys.path.insert(0, ml_dir)


def _fingerprint(*files: Path) -> tuple[str, str | None]:
    """Short content-independent version id (size + mtime of the weight files) and the training date."""
    h, newest = hashlib.sha1(), 0.0
    for f in files:
        if f.exists():
            st = f.stat()
            h.update(f"{f.name}:{st.st_size}:{int(st.st_mtime)}".encode())
            newest = max(newest, st.st_mtime)
    date = dt.datetime.fromtimestamp(newest, dt.timezone.utc).isoformat(timespec="seconds") if newest else None
    return h.hexdigest()[:8], date


class TextEngine:
    def __init__(self) -> None:
        self._detector = None
        self._lock = threading.Lock()
        self._load_error: str | None = None

    @property
    def model_dir(self) -> Path:
        return get_settings().models_path / "text"

    def available(self) -> bool:
        return (self.model_dir / "meta.json").exists() and (self.model_dir / "heads.pt").exists()

    def info(self) -> dict[str, Any]:
        d = self.model_dir
        if not self.available():
            return {"key": "text", "available": False, "reason": "No trained text model was found. Train it with `python -m src.train_text` in the ml folder."}
        meta = json.loads((d / "meta.json").read_text())
        version, trained_at = _fingerprint(d / "heads.pt", d / "encoder" / "model.safetensors")
        return {
            "key": "text", "available": True, "name": meta.get("base_model", "transformer"),
            "version": f"{meta.get('base_model', 'model')}-{version}", "trained_at": trained_at,
            "thresholds": meta["thresholds"], "max_len": meta.get("max_len", 160), "techniques": meta["techniques"],
            "loaded": self._detector is not None, "device": str(self._detector.device) if self._detector else None,
            "load_error": self._load_error,
        }

    def _load(self):
        if self._detector is None:
            if not self.available():
                raise ModelUnavailable("The text model has not been trained yet.")
            _ensure_ml_on_path()
            try:
                from src.infer import Detector  # existing project code, unchanged

                t0 = time.perf_counter()
                self._detector = Detector(str(self.model_dir), device=get_settings().inference_device)
                log.info("text model loaded on %s in %.1fs", self._detector.device, time.perf_counter() - t0)
            except Exception as exc:
                self._load_error = str(exc)
                log.exception("failed to load the text model")
                raise ModelUnavailable(f"The text model could not be loaded: {exc}") from exc
        return self._detector

    def predict(self, text: str) -> tuple[dict[str, Any], int]:
        """Run the detector. Returns (raw output of Detector.predict, duration in ms)."""
        with self._lock:
            det = self._load()
            t0 = time.perf_counter()
            raw = det.predict(text)
            return raw, int((time.perf_counter() - t0) * 1000)


class MemeEngine:
    TASK_DIRS = ("meme_binary", "meme_techniques")

    def __init__(self) -> None:
        self._detector = None
        self._lock = threading.Lock()

    def _dirs(self) -> list[Path]:
        return [get_settings().models_path / d for d in self.TASK_DIRS]

    def trained_tasks(self) -> list[str]:
        tasks = []
        for d in self._dirs():
            if (d / "meta.json").exists() and (d / "head.pt").exists():
                tasks.append(json.loads((d / "meta.json").read_text()).get("task", d.name))
        return tasks

    def available(self) -> bool:
        return bool(self.trained_tasks())

    def info(self) -> dict[str, Any]:
        tasks = self.trained_tasks()
        if not tasks:
            return {"key": "meme", "available": False, "tasks": [],
                    "reason": "No trained meme model was found. It needs the SemEval-2024 Task 4 data; see ml/README.md."}
        version, trained_at = _fingerprint(*[d / "head.pt" for d in self._dirs()])
        return {"key": "meme", "available": True, "tasks": tasks, "name": "CLIP ViT-B/32 + MLP head",
                "version": f"clip-vitb32-{version}", "trained_at": trained_at, "loaded": self._detector is not None}

    def predict(self, image, caption: str) -> tuple[dict[str, Any], int]:
        with self._lock:
            if self._detector is None:
                if not self.available():
                    raise ModelUnavailable("The meme model has not been trained yet.")
                _ensure_ml_on_path()
                try:
                    from src.train_meme import MemeDetector

                    self._detector = MemeDetector([str(d) for d in self._dirs()], device=get_settings().inference_device)
                except Exception as exc:
                    log.exception("failed to load the meme model")
                    raise ModelUnavailable(f"The meme model could not be loaded: {exc}") from exc
            t0 = time.perf_counter()
            raw = self._detector.predict(image, caption)
            return raw, int((time.perf_counter() - t0) * 1000)


text_engine = TextEngine()
meme_engine = MemeEngine()
