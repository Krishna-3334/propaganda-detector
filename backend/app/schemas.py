"""Request and response models."""
from __future__ import annotations

import datetime as dt
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


# ---- auth -------------------------------------------------------------------
class RegisterRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=10, max_length=128)
    organisation: str = Field(default="", max_length=160)
    job_title: str = Field(default="", max_length=120)

    @field_validator("full_name")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Name cannot be blank.")
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: EmailStr
    full_name: str
    organisation: str
    job_title: str
    role: str
    created_at: dt.datetime


class TokenOut(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int
    user: UserOut


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=120)
    organisation: str | None = Field(default=None, max_length=160)
    job_title: str | None = Field(default=None, max_length=120)


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=10, max_length=128)


# ---- analysis ---------------------------------------------------------------
class TextAnalysisRequest(BaseModel):
    text: str = Field(min_length=1)
    source_type: Literal["post", "article", "comment"] = "post"


class AnalysisSummary(BaseModel):
    id: int
    reference: str
    kind: str
    source_type: str
    excerpt: str
    verdict: str
    confidence: float
    sentence_count: int
    flagged_count: int
    model_name: str
    created_at: dt.datetime


class AnalysisDetail(AnalysisSummary):
    model_version: str
    duration_ms: int
    result: dict[str, Any]


class AnalysisPage(BaseModel):
    items: list[AnalysisSummary]
    total: int
    page: int
    page_size: int
    pages: int


# ---- reports ----------------------------------------------------------------
class ReportRequest(BaseModel):
    kind: Literal["investigation", "evaluation"]
    analysis_id: int | None = None


class ReportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    kind: str
    title: str
    summary: str
    analysis_id: int | None
    filename: str
    size_bytes: int
    created_at: dt.datetime
