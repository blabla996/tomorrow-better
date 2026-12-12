"""SPEC §6.4 — hidden cost calculations."""

from datetime import date

from app.services.costs import AidDates, ExpenseItem, aid_metrics, summarize

TODAY = date(2026, 12, 12)
APPLIED = date(2026, 1, 10)


def physio(day: date, cents: int = 4500) -> ExpenseItem:
    return ExpenseItem(date=day, amount_cents=cents, category="physiotherapy", aid_application_id=1)


EXPENSES = [
    physio(date(2025, 12, 20)),  # before applying
    physio(date(2026, 2, 1)),
    physio(date(2026, 6, 1)),
    physio(date(2026, 11, 1)),
]


def aid(**kwargs) -> AidDates:
    base = {
        "application_date": APPLIED,
        "resolution_date": None,
        "payment_start_date": None,
        "retroactive_amount_cents": None,
        "status": "in_review",
    }
    base.update(kwargs)
    return AidDates(**base)


def test_pending_aid_counts_until_today():
    m = aid_metrics(aid(), EXPENSES, TODAY)
    assert m.wait_end == TODAY
    assert m.wait_days == (TODAY - APPLIED).days
    assert m.is_waiting
    assert m.cost_before_application_cents == 4500
    assert m.cost_during_wait_cents == 3 * 4500
    assert m.net_cost_cents == 4 * 4500


def test_resolved_without_payment_ends_at_resolution():
    m = aid_metrics(aid(resolution_date=date(2026, 5, 1), status="granted"), EXPENSES, TODAY)
    assert m.wait_end == date(2026, 5, 1)
    assert m.cost_during_wait_cents == 4500  # only February
    assert m.is_waiting  # granted but not paid yet


def test_paid_aid_ends_at_first_payment():
    m = aid_metrics(
        aid(
            resolution_date=date(2026, 5, 1),
            payment_start_date=date(2026, 7, 1),
            status="granted",
        ),
        EXPENSES,
        TODAY,
    )
    assert m.wait_end == date(2026, 7, 1)
    assert m.cost_before_aid_cents == 3 * 4500
    assert not m.is_waiting


def test_retroactive_amount_is_subtracted_and_never_negative():
    m = aid_metrics(aid(retroactive_amount_cents=5000), EXPENSES, TODAY)
    assert m.net_cost_cents == 4 * 4500 - 5000
    m = aid_metrics(aid(retroactive_amount_cents=10_000_000), EXPENSES, TODAY)
    assert m.net_cost_cents == 0


def test_denied_aid_is_not_waiting():
    m = aid_metrics(aid(resolution_date=date(2026, 8, 1), status="denied"), EXPENSES, TODAY)
    assert not m.is_waiting
    assert m.wait_end == date(2026, 8, 1)


def test_summary_groups_by_category_and_month():
    items = EXPENSES + [
        ExpenseItem(date=date(2026, 6, 15), amount_cents=3000, category="transport")
    ]
    s = summarize(items, date(2026, 1, 1), TODAY)
    assert s.total_cents == 3 * 4500 + 3000
    assert s.by_category == {"physiotherapy": 13500, "transport": 3000}
    assert s.by_month["2026-06"] == 7500
    assert all(isinstance(v, int) for v in s.by_month.values())
