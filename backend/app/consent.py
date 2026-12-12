"""Consent scopes and the server-side check `require_consent(scope)` (SPEC §7)."""

from collections.abc import Callable

from fastapi import Depends
from sqlmodel import Session, select

from app.db import get_session
from app.models import ConsentRecord, User
from app.security import get_current_user

SCOPES = (
    "essential",
    "weather_location",
    "wearable",
    "voice_assistant",  # browser speech: Google transcribes the audio in Chrome
    "reward_program",
    "research_anonymized",
)


class ConsentRequiredError(Exception):
    """Turned into `403 {"detail": "consent_required", "scope": ...}` in main.py."""

    def __init__(self, scope: str) -> None:
        self.scope = scope


def current_consents(session: Session, user_id: str) -> dict[str, bool]:
    rows = session.exec(
        select(ConsentRecord).where(ConsentRecord.user_id == user_id).order_by(ConsentRecord.id)  # type: ignore[arg-type]
    ).all()
    state = {scope: False for scope in SCOPES}
    for row in rows:  # later rows overwrite earlier ones
        state[row.scope] = row.granted
    return state


def has_consent(session: Session, user_id: str, scope: str) -> bool:
    return current_consents(session, user_id).get(scope, False)


def require_consent(scope: str) -> Callable[..., User]:
    """FastAPI dependency: returns the user, or fails with 403 if the scope is not granted."""

    def dependency(
        user: User = Depends(get_current_user),
        session: Session = Depends(get_session),
    ) -> User:
        if not has_consent(session, user.id, scope):
            raise ConsentRequiredError(scope)
        return user

    return dependency
