from __future__ import annotations

import io
import logging
import math
import re
import uuid
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from PIL import Image, UnidentifiedImageError
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ...core.config import get_settings
from ...core.ratelimit import rate_limit
from ...db.models import Analysis, User
from ...db.session import get_db
from ...schemas import AnalysisDetail, AnalysisPage, AnalysisSummary, TextAnalysisRequest
from ...services.analysis import build_meme_result, build_text_result, excerpt
from ...services.inference import ModelUnavailable, meme_engine, text_engine
from ..deps import current_user

log = logging.getLogger("pi.analysis")
router = APIRouter(prefix="/analysis", tags=["analysis"])

ALLOWED_IMAGE_FORMATS = {"PNG": ".png", "JPEG": ".jpg", "WEBP": ".webp"}


def _summary(a: Analysis) -> AnalysisSummary:
    return AnalysisSummary(id=a.id, reference=a.reference, kind=a.kind, source_type=a.source_type, excerpt=a.excerpt, verdict=a.verdict,
                           confidence=a.confidence, sentence_count=a.sentence_count, flagged_count=a.flagged_count,
                           model_name=a.model_name, created_at=a.created_at)


def _detail(a: Analysis) -> AnalysisDetail:
    return AnalysisDetail(**_summary(a).model_dump(), model_version=a.model_version, duration_ms=a.duration_ms, result=a.result)


def _owned(db: Session, user: User, analysis_id: int) -> Analysis:
    a = db.get(Analysis, analysis_id)
    if a is None or a.user_id != user.id:  # 404 for other users' records too, so ids cannot be probed
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Investigation not found.")
    return a


def _unavailable(exc: ModelUnavailable) -> HTTPException:
    return HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, detail={"code": "model_unavailable", "message": str(exc)})


@router.post("/text", response_model=AnalysisDetail, status_code=status.HTTP_201_CREATED, dependencies=[Depends(rate_limit("analysis"))])
def analyse_text(body: TextAnalysisRequest, user: User = Depends(current_user), db: Session = Depends(get_db)) -> AnalysisDetail:
    """Run the trained text model on a post, comment or article and store the result."""
    text = body.text.strip()
    limit = get_settings().max_text_chars
    if not text:
        raise HTTPException(422, detail="Enter some text to analyse.")
    if len(text) > limit:
        raise HTTPException(413, detail=f"Text is limited to {limit:,} characters.")
    try:
        raw, ms = text_engine.predict(text)
    except ModelUnavailable as exc:
        raise _unavailable(exc) from exc
    info = text_engine.info()
    result = build_text_result(text, raw, info, ms)
    a = Analysis(user_id=user.id, kind="text", source_type=body.source_type, excerpt=excerpt(text), input_text=text,
                 verdict=result["verdict"], confidence=result["confidence"], sentence_count=result["stats"]["sentences"],
                 flagged_count=result["stats"]["flagged"], model_name=info["name"], model_version=info["version"], duration_ms=ms, result=result)
    db.add(a)
    db.commit()
    log.info("text analysis %s user=%s verdict=%s sentences=%s ms=%s", a.reference, user.id, a.verdict, a.sentence_count, ms)
    return _detail(a)


@router.post("/meme", response_model=AnalysisDetail, status_code=status.HTTP_201_CREATED, dependencies=[Depends(rate_limit("analysis"))])
def analyse_meme(image: UploadFile = File(...), caption: str = Form("", max_length=1000),
                 user: User = Depends(current_user), db: Session = Depends(get_db)) -> AnalysisDetail:
    """Run the meme model on an image and its caption. Returns 503 `model_unavailable` until a meme model is trained."""
    s = get_settings()
    data = image.file.read(s.max_upload_bytes + 1)
    if len(data) > s.max_upload_bytes:
        raise HTTPException(413, detail=f"Images are limited to {s.max_upload_bytes // (1024 * 1024)} MB.")
    if not data:
        raise HTTPException(422, detail="The uploaded file is empty.")
    # Trust the decoded bytes, not the file name or the declared content type.
    try:
        Image.open(io.BytesIO(data)).verify()
        img = Image.open(io.BytesIO(data))
        fmt = img.format
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail="The file is not a readable image.") from exc
    if fmt not in ALLOWED_IMAGE_FORMATS:
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail="Upload a PNG, JPG or WEBP image.")
    if img.width * img.height > 40_000_000:
        raise HTTPException(413, detail="The image has too many pixels.")
    if not meme_engine.available():
        raise _unavailable(ModelUnavailable(meme_engine.info()["reason"]))
    caption = caption.strip()
    try:
        raw, ms = meme_engine.predict(img.convert("RGB"), caption)
    except ModelUnavailable as exc:
        raise _unavailable(exc) from exc
    info = meme_engine.info()
    folder = s.storage_dir / "memes"
    folder.mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}{ALLOWED_IMAGE_FORMATS[fmt]}"
    (folder / name).write_bytes(data)
    result = build_meme_result(caption, raw, info, ms, {"width": img.width, "height": img.height, "format": fmt, "bytes": len(data)})
    a = Analysis(user_id=user.id, kind="meme", source_type="meme", excerpt=excerpt(caption) or "Meme without caption", input_text=caption,
                 image_path=name, verdict=result["verdict"], confidence=result["confidence"], sentence_count=0, flagged_count=0,
                 model_name=info["name"], model_version=info["version"], duration_ms=ms, result=result)
    db.add(a)
    db.commit()
    return _detail(a)


@router.get("/history", response_model=AnalysisPage)
def history(q: str | None = Query(None, max_length=200), kind: Literal["text", "meme"] | None = None,
            verdict: Literal["propaganda", "not_propaganda"] | None = None,
            sort: Literal["newest", "oldest", "confidence_desc", "confidence_asc"] = "newest",
            page: int = Query(1, ge=1), page_size: int = Query(10, ge=1, le=100),
            user: User = Depends(current_user), db: Session = Depends(get_db)) -> AnalysisPage:
    stmt = select(Analysis).where(Analysis.user_id == user.id)
    if kind:
        stmt = stmt.where(Analysis.kind == kind)
    if verdict:
        stmt = stmt.where(Analysis.verdict == verdict)
    if q and q.strip():
        term = q.strip()
        conds = [Analysis.input_text.ilike(f"%{term}%")]
        m = re.fullmatch(r"(?:inv-?)?0*(\d+)", term, re.I)
        if m:
            conds.append(Analysis.id == int(m.group(1)))
        stmt = stmt.where(or_(*conds))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    order = {"newest": Analysis.created_at.desc(), "oldest": Analysis.created_at.asc(),
             "confidence_desc": Analysis.confidence.desc(), "confidence_asc": Analysis.confidence.asc()}[sort]
    rows = db.scalars(stmt.order_by(order, Analysis.id.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    return AnalysisPage(items=[_summary(a) for a in rows], total=total, page=page, page_size=page_size, pages=max(1, math.ceil(total / page_size)))


@router.get("/{analysis_id}", response_model=AnalysisDetail)
def get_analysis(analysis_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> AnalysisDetail:
    return _detail(_owned(db, user, analysis_id))


@router.get("/{analysis_id}/image")
def get_analysis_image(analysis_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> FileResponse:
    a = _owned(db, user, analysis_id)
    path = get_settings().storage_dir / "memes" / Path(a.image_path or "").name
    if not a.image_path or not path.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="This investigation has no image.")
    return FileResponse(path)


@router.delete("/{analysis_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_analysis(analysis_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> None:
    a = _owned(db, user, analysis_id)
    if a.image_path:
        (get_settings().storage_dir / "memes" / Path(a.image_path).name).unlink(missing_ok=True)
    db.delete(a)
    db.commit()
