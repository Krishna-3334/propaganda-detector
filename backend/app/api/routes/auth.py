from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ...core.ratelimit import rate_limit
from ...core.security import create_access_token, hash_password, verify_password
from ...db.models import User
from ...db.session import get_db
from ...schemas import LoginRequest, PasswordChange, ProfileUpdate, RegisterRequest, TokenOut, UserOut
from ..deps import current_user

router = APIRouter(prefix="/auth", tags=["auth"])


def _token(user: User) -> TokenOut:
    token, ttl = create_access_token(user.id)
    return TokenOut(access_token=token, expires_in=ttl, user=UserOut.model_validate(user))


@router.post("/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED, dependencies=[Depends(rate_limit("auth"))])
def register(body: RegisterRequest, db: Session = Depends(get_db)) -> TokenOut:
    email = body.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, detail="An account with this email already exists.")
    # The first account on a fresh installation becomes the administrator.
    is_first = (db.scalar(select(func.count()).select_from(User)) or 0) == 0
    user = User(email=email, full_name=body.full_name, organisation=body.organisation.strip(), job_title=body.job_title.strip(),
                role="admin" if is_first else "analyst", password_hash=hash_password(body.password))
    db.add(user)
    db.commit()
    return _token(user)


@router.post("/login", response_model=TokenOut, dependencies=[Depends(rate_limit("auth"))])
def login(body: LoginRequest, db: Session = Depends(get_db)) -> TokenOut:
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    # Same message for an unknown email and a wrong password, so accounts cannot be enumerated.
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="Incorrect email or password.")
    return _token(user)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)) -> User:
    return user


@router.patch("/me", response_model=UserOut)
def update_me(body: ProfileUpdate, user: User = Depends(current_user), db: Session = Depends(get_db)) -> User:
    for field, value in body.model_dump(exclude_unset=True).items():
        if value is not None:
            setattr(user, field, value.strip())
    if not user.full_name:
        raise HTTPException(422, detail="Name cannot be blank.")
    db.add(user)
    db.commit()
    return user


@router.post("/password", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(rate_limit("auth"))])
def change_password(body: PasswordChange, user: User = Depends(current_user), db: Session = Depends(get_db)) -> None:
    if not verify_password(body.current_password, user.password_hash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="The current password is incorrect.")
    user.password_hash = hash_password(body.new_password)
    db.add(user)
    db.commit()
