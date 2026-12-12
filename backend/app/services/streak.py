"""Gentle streak and the "ayuda por constancia" piggy bank (SPEC §2). Pure functions.

One level per year of streak: year 1 pays 1 € per registered day, year 2 pays 2 €...
up to 10 € per day from year 10. Seven missed days in a row lower one level.
"""

from dataclasses import dataclass, field
from datetime import date, timedelta

DAYS_PER_LEVEL = 365  # one level per year of registered days
MAX_LEVEL = 10
CENTS_PER_LEVEL = 100  # level N pays N €
DAILY_CAP_CENTS = 1000  # 10 € per day
MISSES_TO_DROP = 7  # the 7th missed day in a row lowers one level
GRACE_DAYS = MISSES_TO_DROP - 1  # missed days in a row that change nothing


def level_for(streak_days: int) -> int:
    """Days 1-365 -> level 1, days 366-730 -> level 2 ... up to MAX_LEVEL."""
    if streak_days <= 0:
        return 1
    return min(MAX_LEVEL, (streak_days - 1) // DAYS_PER_LEVEL + 1)


def level_start(level: int) -> int:
    """First streak day of a level (level 1 starts at day 1)."""
    return (level - 1) * DAYS_PER_LEVEL + 1


def reward_for(streak_days: int) -> int:
    return min(level_for(streak_days) * CENTS_PER_LEVEL, DAILY_CAP_CENTS)


def downgrade(streak_days: int) -> int:
    """Go down one level, to the start of the previous one; from level 1 or 2 back to 0."""
    level = level_for(streak_days)
    if level <= 2:
        return 0
    return level_start(level - 1)


def next_level_at(streak_days: int) -> int | None:
    level = level_for(streak_days)
    if level >= MAX_LEVEL:
        return None
    return level_start(level + 1)


def is_reward_eligible(checkin_date: date, first_saved_local: date) -> bool:
    """Only check-ins saved on the same day or the next day count (no back-filling)."""
    return first_saved_local <= checkin_date + timedelta(days=1)


@dataclass(frozen=True)
class LedgerEntry:
    date: date
    streak_days: int
    level: int
    amount_cents: int


@dataclass
class StreakState:
    streak_days: int
    level: int
    grace_left: int
    next_level_at: int | None
    registered_today: bool
    ledger: list[LedgerEntry] = field(default_factory=list)


def compute_streak(registered: set[date], today: date) -> StreakState:
    """Walk day by day from the first registered day until today.

    - A registered day adds 1 to the streak and earns the reward of its level.
    - Up to GRACE_DAYS consecutive missed days change nothing.
    - Every MISSES_TO_DROP-th consecutive missed day lowers the streak one level.
    - Today is never counted as missed (the person can still register).
    """
    days = {d for d in registered if d <= today}
    if not days:
        return StreakState(0, 1, GRACE_DAYS, level_start(2), False)

    streak = 0
    misses = 0
    ledger: list[LedgerEntry] = []
    day = min(days)
    while day <= today:
        if day in days:
            misses = 0
            streak += 1
            ledger.append(LedgerEntry(day, streak, level_for(streak), reward_for(streak)))
        elif day != today:
            misses += 1
            if misses % MISSES_TO_DROP == 0:
                streak = downgrade(streak)
        day += timedelta(days=1)

    return StreakState(
        streak_days=streak,
        level=level_for(streak),
        grace_left=GRACE_DAYS - misses % MISSES_TO_DROP,
        next_level_at=next_level_at(streak),
        registered_today=today in days,
        ledger=ledger,
    )
