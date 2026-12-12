"""Small database helpers shared by several routers."""

from datetime import date, timedelta

from sqlmodel import Session, select

from app.consent import has_consent
from app.models import DailyCheckin, RewardLedger, User, UserProfile
from app.services.streak import LedgerEntry, StreakState, compute_streak, is_reward_eligible
from app.timeutils import local_date_of, local_today


def get_profile(session: Session, user_id: str) -> UserProfile:
    profile = session.get(UserProfile, user_id)
    if profile is None:
        profile = UserProfile(user_id=user_id)
        session.add(profile)
        session.commit()
        session.refresh(profile)
    return profile


def user_today(session: Session, user: User) -> date:
    return local_today(get_profile(session, user.id).timezone)


def refresh_streak(
    session: Session, user: User, backfill: bool = False
) -> tuple[StreakState, list[LedgerEntry]]:
    """Recompute the streak and store new piggy-bank rows.

    Existing ledger rows are never changed or deleted: money earned is never lost.
    Rows are only written while the `reward_program` consent is granted, and only for
    today or yesterday (so enabling the consent later does not pay past days).
    `backfill=True` is only used by the demo seed.
    Returns the current state and the ledger rows created now.
    """
    profile = get_profile(session, user.id)
    tz = profile.timezone
    today = local_today(tz)

    checkins = session.exec(select(DailyCheckin).where(DailyCheckin.user_id == user.id)).all()
    ledger_rows = session.exec(select(RewardLedger).where(RewardLedger.user_id == user.id)).all()
    already_paid = {row.date for row in ledger_rows}

    registered = {date.fromisoformat(d) for d in already_paid}
    for c in checkins:
        day = date.fromisoformat(c.date)
        if is_reward_eligible(day, local_date_of(c.first_saved_at, tz)):
            registered.add(day)

    state = compute_streak(registered, today)

    created: list[LedgerEntry] = []
    if has_consent(session, user.id, "reward_program"):
        earliest_payable = today - timedelta(days=1)
        for entry in state.ledger:
            if entry.date.isoformat() in already_paid:
                continue
            if backfill or entry.date >= earliest_payable:
                session.add(
                    RewardLedger(
                        user_id=user.id,
                        date=entry.date.isoformat(),
                        streak_days=entry.streak_days,
                        level=entry.level,
                        amount_cents=entry.amount_cents,
                    )
                )
                created.append(entry)
        session.commit()
    return state, created
