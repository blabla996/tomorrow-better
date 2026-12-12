"""Hidden cost calculations (SPEC §6.2). Pure functions, integers only (cents)."""

from dataclasses import dataclass
from datetime import date, timedelta


@dataclass(frozen=True)
class ExpenseItem:
    date: date
    amount_cents: int
    category: str
    aid_application_id: int | None = None


@dataclass(frozen=True)
class AidDates:
    application_date: date
    resolution_date: date | None
    payment_start_date: date | None
    retroactive_amount_cents: int | None
    status: str


@dataclass(frozen=True)
class AidMetrics:
    wait_end: date
    wait_days: int
    is_waiting: bool  # still not paid and not denied
    cost_before_application_cents: int
    cost_during_wait_cents: int
    cost_before_aid_cents: int
    net_cost_cents: int


def aid_metrics(aid: AidDates, linked: list[ExpenseItem], today: date) -> AidMetrics:
    wait_end = aid.payment_start_date or aid.resolution_date or today
    wait_days = max(0, (wait_end - aid.application_date).days)
    # While still waiting (no end date yet), today's expenses also count.
    still_open = aid.payment_start_date is None and aid.resolution_date is None
    end_exclusive = wait_end + timedelta(days=1) if still_open else wait_end
    before_application = sum(e.amount_cents for e in linked if e.date < aid.application_date)
    during_wait = sum(
        e.amount_cents for e in linked if aid.application_date <= e.date < end_exclusive
    )
    cost_before_aid = before_application + during_wait
    net = max(0, cost_before_aid - (aid.retroactive_amount_cents or 0))
    is_waiting = aid.payment_start_date is None and aid.status not in ("denied",)
    return AidMetrics(
        wait_end=wait_end,
        wait_days=wait_days,
        is_waiting=is_waiting,
        cost_before_application_cents=before_application,
        cost_during_wait_cents=during_wait,
        cost_before_aid_cents=cost_before_aid,
        net_cost_cents=net,
    )


@dataclass(frozen=True)
class CostSummary:
    total_cents: int
    by_category: dict[str, int]
    by_month: dict[str, int]  # 'YYYY-MM' -> cents, sorted by month


def summarize(expenses: list[ExpenseItem], date_from: date, date_to: date) -> CostSummary:
    in_range = [e for e in expenses if date_from <= e.date <= date_to]
    by_category: dict[str, int] = {}
    by_month: dict[str, int] = {}
    for e in in_range:
        by_category[e.category] = by_category.get(e.category, 0) + e.amount_cents
        month = e.date.strftime("%Y-%m")
        by_month[month] = by_month.get(month, 0) + e.amount_cents
    return CostSummary(
        total_cents=sum(e.amount_cents for e in in_range),
        by_category=dict(sorted(by_category.items(), key=lambda kv: -kv[1])),
        by_month=dict(sorted(by_month.items())),
    )
