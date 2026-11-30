"""Model information, reports and the dashboard overview."""
from __future__ import annotations

import datetime as dt
import uuid
from collections import Counter
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ...core.config import get_settings
from ...db.models import Analysis, Report, User
from ...db.session import get_db
from ...schemas import ReportOut, ReportRequest
from ...services import reports as pdf
from ...services.performance import headline_metrics, model_information, model_performance
from ..deps import current_user

models_router = APIRouter(prefix="/models", tags=["models"])
reports_router = APIRouter(prefix="/reports", tags=["reports"])
dashboard_router = APIRouter(prefix="/dashboard", tags=["dashboard"])


# ---- models -----------------------------------------------------------------
@models_router.get("/performance")
def performance(_: User = Depends(current_user)) -> dict:
    """Evaluation metrics read from the files written by the training scripts. Missing files give null sections."""
    return model_performance()


@models_router.get("/summary")
def summary() -> dict:
    """Public headline figures for the landing page: model name, F1 scores and test-set size. Null until a model is trained."""
    return {"metrics": headline_metrics()}


@models_router.get("/information")
def information(_: User = Depends(current_user)) -> dict:
    """Which models are trained and loadable, with their thresholds and versions."""
    return model_information()


# ---- reports ----------------------------------------------------------------
def _reports_dir() -> Path:
    d = get_settings().storage_dir / "reports"
    d.mkdir(parents=True, exist_ok=True)
    return d


@reports_router.post("/generate", response_model=ReportOut, status_code=status.HTTP_201_CREATED)
def generate(body: ReportRequest, user: User = Depends(current_user), db: Session = Depends(get_db)) -> Report:
    if body.kind == "investigation":
        a = db.get(Analysis, body.analysis_id) if body.analysis_id else None
        if a is None or a.user_id != user.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Investigation not found.")
        data = pdf.investigation_pdf(a.reference, a.created_at, user.full_name, a.result)
        verdict = {"propaganda": "Propaganda", "not_propaganda": "Not propaganda"}.get(a.verdict, "Not classified")
        title, summary = f"Investigation {a.reference}", f"{verdict}, confidence {a.confidence:.3f}. {a.excerpt}"
        download, analysis_id = f"{a.reference}.pdf", a.id
    else:
        perf = model_performance()
        if not perf["text"]:
            raise HTTPException(status.HTTP_409_CONFLICT, detail="No evaluation metrics are available yet. Train the text model first.")
        data = pdf.evaluation_pdf(perf)
        t = perf["text"]
        title = "Text track evaluation"
        summary = f"{t['model']}: sentence F1 {t['sentence']['f1']:.2f}, technique micro-F1 {t['techniques']['micro_f1']:.2f}, span F1 {t['spans']['f1']:.2f}."
        download, analysis_id = "text-track-evaluation.pdf", None
    stored = f"{uuid.uuid4().hex}.pdf"
    (_reports_dir() / stored).write_bytes(data)
    r = Report(user_id=user.id, analysis_id=analysis_id, kind=body.kind, title=title, summary=summary[:400], filename=f"{stored}|{download}", size_bytes=len(data))
    db.add(r)
    db.commit()
    return r


@reports_router.get("", response_model=list[ReportOut])
def list_reports(user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[Report]:
    return list(db.scalars(select(Report).where(Report.user_id == user.id).order_by(Report.created_at.desc(), Report.id.desc())).all())


def _owned_report(db: Session, user: User, report_id: int) -> Report:
    r = db.get(Report, report_id)
    if r is None or r.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Report not found.")
    return r


@reports_router.get("/{report_id}/download")
def download(report_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> FileResponse:
    r = _owned_report(db, user, report_id)
    stored, _, name = r.filename.partition("|")
    path = _reports_dir() / Path(stored).name
    if not path.is_file():
        raise HTTPException(status.HTTP_410_GONE, detail="The report file is no longer stored. Generate it again.")
    return FileResponse(path, media_type="application/pdf", filename=name or "report.pdf")


@reports_router.delete("/{report_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_report(report_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> None:
    r = _owned_report(db, user, report_id)
    (_reports_dir() / Path(r.filename.partition("|")[0]).name).unlink(missing_ok=True)
    db.delete(r)
    db.commit()


# ---- dashboard --------------------------------------------------------------
@dashboard_router.get("/overview")
def overview(user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    """The signed-in analyst's own activity, plus the model's headline evaluation figures."""
    base = select(func.count()).select_from(Analysis).where(Analysis.user_id == user.id)
    total = db.scalar(base) or 0
    flagged = db.scalar(base.where(Analysis.verdict == "propaganda")) or 0
    reports = db.scalar(select(func.count()).select_from(Report).where(Report.user_id == user.id)) or 0
    recent = db.scalars(select(Analysis).where(Analysis.user_id == user.id).order_by(Analysis.created_at.desc(), Analysis.id.desc()).limit(200)).all()

    today = dt.datetime.now(dt.timezone.utc).date()
    days = [today - dt.timedelta(days=i) for i in range(13, -1, -1)]
    per_day = {d: {"date": d.isoformat(), "total": 0, "flagged": 0} for d in days}
    techniques: Counter[str] = Counter()
    for a in recent:
        created = a.created_at if a.created_at.tzinfo else a.created_at.replace(tzinfo=dt.timezone.utc)
        d = created.astimezone(dt.timezone.utc).date()
        if d in per_day:
            per_day[d]["total"] += 1
            per_day[d]["flagged"] += int(a.verdict == "propaganda")
        for t in a.result.get("techniques", []):
            techniques[t["label"]] += 1
    latest = recent[0] if recent else None
    return {
        "counts": {"analyses": total, "flagged": flagged, "clear": total - flagged, "reports": reports},
        "activity": list(per_day.values()),
        "technique_frequency": [{"label": k, "count": v} for k, v in techniques.most_common(8)],
        "recent": [{"id": a.id, "reference": a.reference, "kind": a.kind, "excerpt": a.excerpt, "verdict": a.verdict,
                    "confidence": a.confidence, "flagged_count": a.flagged_count, "sentence_count": a.sentence_count,
                    "created_at": a.created_at} for a in recent[:6]],
        "latest": ({"id": latest.id, "reference": latest.reference, "kind": latest.kind, "created_at": latest.created_at,
                    "result": latest.result} if latest else None),
        "model": headline_metrics(),
        "models": model_information(),
    }
