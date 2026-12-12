"""SPEC §2.5 — gentle streak and piggy bank: one level per year, cap 10 € per day."""

from datetime import date, timedelta

from app.services.streak import (
    compute_streak,
    downgrade,
    is_reward_eligible,
    level_for,
    next_level_at,
    reward_for,
)

TODAY = date(2026, 12, 12)


def days_back(*offsets: int) -> set[date]:
    return {TODAY - timedelta(days=o) for o in offsets}


def continuous(n: int, end_offset: int = 0) -> set[date]:
    return days_back(*range(end_offset, end_offset + n))


def test_levels_are_years():
    assert [level_for(d) for d in (1, 365, 366, 730, 731)] == [1, 1, 2, 2, 3]
    assert level_for(365 * 9 + 1) == 10
    assert level_for(365 * 30) == 10  # never above the top level
    assert next_level_at(1) == 366
    assert next_level_at(366) == 731
    assert next_level_at(365 * 9 + 1) is None


def test_reward_grows_one_euro_per_year_up_to_ten():
    assert reward_for(1) == 100
    assert reward_for(366) == 200
    assert reward_for(731) == 300
    assert reward_for(365 * 9 + 1) == 1000
    assert reward_for(365 * 20) == 1000


def test_first_year_pays_one_euro_then_two():
    state = compute_streak(continuous(370), TODAY)
    assert state.streak_days == 370
    assert state.level == 2
    amounts = [e.amount_cents for e in state.ledger]
    assert amounts[:365] == [100] * 365
    assert amounts[365:] == [200] * 5
    assert max(amounts) <= 1000


def test_six_missed_days_do_not_break_the_streak():
    registered = continuous(10, end_offset=7) | {TODAY}  # missed offsets 1..6
    state = compute_streak(registered, TODAY)
    assert state.streak_days == 11


def test_seven_missed_days_go_down_to_the_start_of_the_previous_level():
    registered = continuous(800, end_offset=8) | {TODAY}  # level 3, then 7 missed days
    state = compute_streak(registered, TODAY)
    assert state.streak_days == 366 + 1  # start of level 2, plus today
    assert state.level == 2
    assert state.ledger[-1].amount_cents == 200


def test_seven_missed_days_at_level_1_or_2_reset_to_zero():
    assert downgrade(100) == 0
    assert downgrade(400) == 0
    assert downgrade(800) == 366
    state = compute_streak(continuous(30, end_offset=8), TODAY)  # 7 missed, today empty
    assert state.streak_days == 0


def test_successive_gaps_go_down_one_level_each_time():
    registered = continuous(1200, end_offset=15) | {TODAY}  # level 4, then 14 missed days
    state = compute_streak(registered, TODAY)
    assert state.level == 2  # 4 -> 3 -> 2
    assert state.streak_days == 366 + 1


def test_today_not_registered_is_not_a_miss():
    state = compute_streak(continuous(5, end_offset=1), TODAY)
    assert state.grace_left == 6
    assert state.registered_today is False


def test_grace_left_counts_down():
    state = compute_streak(continuous(5, end_offset=3), TODAY)  # 2 days missed
    assert state.grace_left == 4


def test_retroactive_checkin_is_not_eligible():
    checkin_day = TODAY - timedelta(days=5)
    assert not is_reward_eligible(checkin_day, TODAY)
    assert is_reward_eligible(TODAY - timedelta(days=1), TODAY)
    assert is_reward_eligible(TODAY, TODAY)


def test_empty_history():
    state = compute_streak(set(), TODAY)
    assert state.streak_days == 0
    assert state.next_level_at == 366
    assert state.ledger == []
