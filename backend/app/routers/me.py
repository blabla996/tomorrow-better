"""Account, profile, location and consents (SPEC §7, §9)."""

import json
import logging

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlmodel import Session, SQLModel, select

from app.config import settings
from app.consent import SCOPES, current_consents, require_consent
from app.db import get_session
from app.models import (
    AidApplication,
    CheckinSymptom,
    ConsentRecord,
    DailyCheckin,
    Event,
    Expense,
    RewardLedger,
    User,
    UserProfile,
    WearableWindow,
)
from app.queries import get_profile
from app.schemas import ConsentUpdate, LocationUpdate, ProfileUpdate
from app.security import clear_session_cookie, get_current_user
from app.services.weather import round_coord
from app.timeutils import utc_now_iso

router = APIRouter(tags=["me"])
log = logging.getLogger("mejorate.me")


def profile_out(profile: UserProfile) -> dict[str, object]:
    return {
        "display_name": profile.display_name,
        "condition": profile.condition,
        "municipality": profile.municipality,
        "has_location": profile.latitude is not None,
        "timezone": profile.timezone,
        "ui_prefs": json.loads(profile.ui_prefs or "{}"),
    }


@router.get("/me")
def get_me(user: User = Depends(get_current_user), session: Session = Depends(get_session)):
    # No consent needed: the app must know the consent state to run onboarding.
    return {
        "user": {"id": user.id, "email": user.email, "is_demo": user.is_demo},
        "profile": profile_out(get_profile(session, user.id)),
        "consents": current_consents(session, user.id),
    }


@router.get("/me/export")
def export_me(
    user: User = Depends(require_consent("essential")),
    session: Session = Depends(get_session),
):
    def rows(model: type[SQLModel]) -> list[dict[str, object]]:
        return [r.model_dump() for r in session.exec(select(model).where(model.user_id == user.id))]  # type: ignore[attr-defined]

    checkins = rows(DailyCheckin)
    ids = [c["id"] for c in checkins]
    symptoms = session.exec(
        select(CheckinSymptom).where(CheckinSymptom.checkin_id.in_(ids))  # type: ignore[union-attr]
    ).all()
    log.info("data_export user_id=%s", user.id)
    return {
        "user": {"id": user.id, "email": user.email, "created_at": user.created_at},
        "profile": get_profile(session, user.id).model_dump(),
        "consent_records": rows(ConsentRecord),
        "checkins": checkins,
        "checkin_symptoms": [s.model_dump() for s in symptoms],
        "reward_ledger": rows(RewardLedger),
        "events": rows(Event),
        "wearable_windows": rows(WearableWindow),
        "aid_applications": rows(AidApplication),
        "expenses": rows(Expense),
    }


@router.delete("/me")
def delete_me(
    response: Response,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    session.delete(user)  # ON DELETE CASCADE removes every row of the user
    session.commit()
    clear_session_cookie(response)
    log.info("account_deleted")
    return {"ok": True}


@router.get("/profile")
def get_profile_route(
    user: User = Depends(require_consent("essential")),
    session: Session = Depends(get_session),
):
    return profile_out(get_profile(session, user.id))


@router.put("/profile")
def update_profile(
    body: ProfileUpdate,
    user: User = Depends(require_consent("essential")),
    session: Session = Depends(get_session),
):
    profile = get_profile(session, user.id)
    if body.display_name is not None:
        profile.display_name = body.display_name.strip() or None
    if body.condition is not None:
        profile.condition = body.condition
    if body.ui_prefs is not None:
        prefs = json.loads(profile.ui_prefs or "{}")
        prefs.update(body.ui_prefs)
        profile.ui_prefs = json.dumps(prefs)
    profile.updated_at = utc_now_iso()
    session.add(profile)
    session.commit()
    return profile_out(profile)


@router.put("/profile/location")
def update_location(
    body: LocationUpdate,
    user: User = Depends(require_consent("weather_location")),
    session: Session = Depends(get_session),
):
    profile = get_profile(session, user.id)
    profile.municipality = body.municipality
    profile.latitude = round_coord(body.latitude)
    profile.longitude = round_coord(body.longitude)
    profile.updated_at = utc_now_iso()
    session.add(profile)
    session.commit()
    return profile_out(profile)


@router.get("/consents")
def get_consents(user: User = Depends(get_current_user), session: Session = Depends(get_session)):
    return {"policy_version": settings.policy_version, **current_consents(session, user.id)}


@router.put("/consents/{scope}")
def put_consent(
    scope: str,
    body: ConsentUpdate,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
):
    if scope not in SCOPES:
        raise HTTPException(status_code=404, detail="unknown_scope")
    if scope == "essential" and not body.granted:
        # Without "essential" there is no service: the way out is deleting the account.
        raise HTTPException(status_code=400, detail="essential_cannot_be_revoked")

    session.add(
        ConsentRecord(
            user_id=user.id,
            scope=scope,
            granted=body.granted,
            policy_version=settings.policy_version,
        )
    )
    if scope == "weather_location" and not body.granted:
        profile = get_profile(session, user.id)
        profile.municipality = None
        profile.latitude = None
        profile.longitude = None
        profile.updated_at = utc_now_iso()
        session.add(profile)
    if scope == "wearable" and not body.granted:
        for window in session.exec(
            select(WearableWindow).where(WearableWindow.user_id == user.id)
        ).all():
            session.delete(window)
    session.commit()
    log.info("consent_changed user_id=%s scope=%s granted=%s", user.id, scope, body.granted)
    return {"policy_version": settings.policy_version, **current_consents(session, user.id)}
