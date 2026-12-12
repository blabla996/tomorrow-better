"""Streak and piggy bank (SPEC §2)."""

import re

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlmodel import Session, col, func, select

from app.consent import require_consent
from app.db import get_session
from app.models import DailyCheckin, RewardLedger, User
from app.queries import refresh_streak, user_today
from app.schemas import StreakOut

router = APIRouter(tags=["streak"])


@router.get("/streak")
def get_streak(
    user: User = Depends(require_consent("essential")),
    session: Session = Depends(get_session),
):
    state, _ = refresh_streak(session, user)
    total_days = session.exec(
        select(func.count()).select_from(DailyCheckin).where(DailyCheckin.user_id == user.id)
    ).one()
    return {
        **StreakOut(
            streak_days=state.streak_days,
            level=state.level,
            grace_left=state.grace_left,
            next_level_at=state.next_level_at,
            registered_today=state.registered_today,
        ).model_dump(),
        "total_days": total_days,
    }


@router.get("/rewards")
def get_rewards(
    user: User = Depends(require_consent("reward_program")),
    session: Session = Depends(get_session),
):
    rows = session.exec(
        select(RewardLedger)
        .where(RewardLedger.user_id == user.id)
        .order_by(col(RewardLedger.date).desc())
    ).all()
    months: dict[str, dict[str, int]] = {}
    for r in rows:
        m = months.setdefault(r.date[:7], {"days": 0, "amount_cents": 0})
        m["days"] += 1
        m["amount_cents"] += r.amount_cents
    this_month = user_today(session, user).strftime("%Y-%m")
    return {
        "total_cents": sum(r.amount_cents for r in rows),
        "this_month_cents": months.get(this_month, {}).get("amount_cents", 0),
        "months": [{"month": k, **v} for k, v in months.items()],
    }


@router.get("/rewards/statement")
def get_statement(
    month: str = Query(),
    user: User = Depends(require_consent("reward_program")),
    session: Session = Depends(get_session),
):
    """Monthly statement. Contains only counts and amounts, never health data."""
    if not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", month):
        raise HTTPException(status_code=422, detail="invalid_month")
    rows = session.exec(
        select(RewardLedger).where(
            RewardLedger.user_id == user.id, col(RewardLedger.date).startswith(month)
        )
    ).all()
    return {
        "program": "ayuda_por_constancia",
        "simulated": True,
        "beneficiary_id": user.id,
        "month": month,
        "days_registered": len(rows),
        "amount_cents": sum(r.amount_cents for r in rows),
        # Only the levels that appear this month, e.g. {"2": 31}
        "by_level": {
            str(level): sum(1 for r in rows if r.level == level)
            for level in sorted({r.level for r in rows})
        },
    }
