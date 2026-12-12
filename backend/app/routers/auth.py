"""Register, login, logout (SPEC §9)."""

import logging

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlmodel import Session, select

from app.config import settings
from app.db import get_session
from app.models import User, UserProfile
from app.schemas import Credentials
from app.security import (
    clear_session_cookie,
    get_current_user,
    hash_password,
    set_session_cookie,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["auth"])
log = logging.getLogger("mejorate.auth")


@router.post("/register", status_code=201)
def register(body: Credentials, response: Response, session: Session = Depends(get_session)):
    if session.exec(select(User).where(User.email == body.email)).first():
        raise HTTPException(status_code=409, detail="email_taken")
    user = User(email=body.email, password_hash=hash_password(body.password))
    session.add(user)
    session.flush()  # insert the user before the profile that references it
    session.add(UserProfile(user_id=user.id))
    session.commit()
    set_session_cookie(response, user.id)
    log.info("user_registered user_id=%s", user.id)
    return {"id": user.id}


@router.post("/login")
def login(body: Credentials, response: Response, session: Session = Depends(get_session)):
    user = session.exec(select(User).where(User.email == body.email)).first()
    if user is None or not verify_password(user.password_hash, body.password):
        raise HTTPException(status_code=401, detail="invalid_credentials")
    set_session_cookie(response, user.id)
    return {"id": user.id}


@router.post("/demo")
def demo_login(response: Response, session: Session = Depends(get_session)):
    """One-tap login into the demo account (created by scripts.seed_demo)."""
    user = session.exec(select(User).where(User.email == settings.demo_email)).first()
    if user is None or not user.is_demo:
        raise HTTPException(status_code=404, detail="demo_not_seeded")
    set_session_cookie(response, user.id)
    return {"id": user.id}


@router.post("/logout")
def logout(response: Response, _user: User = Depends(get_current_user)):
    clear_session_cookie(response)
    return {"ok": True}
