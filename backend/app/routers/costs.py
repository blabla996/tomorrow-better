"""Expenses, aid applications and the hidden cost summary (SPEC §6)."""

import datetime as dt

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlmodel import Session, col, select

from app.consent import require_consent
from app.db import get_session
from app.models import AidApplication, Expense, User
from app.queries import user_today
from app.schemas import AidIn, AidMetricsOut, AidOut, ExpenseIn, ExpenseOut
from app.services.costs import AidDates, ExpenseItem, aid_metrics, summarize
from app.timeutils import utc_now_iso

router = APIRouter(tags=["costs"])
essential = require_consent("essential")


def _d(value: str | None) -> dt.date | None:
    return dt.date.fromisoformat(value) if value else None


def expense_out(e: Expense) -> ExpenseOut:
    return ExpenseOut(
        id=e.id,  # type: ignore[arg-type]
        date=dt.date.fromisoformat(e.date),
        amount_cents=e.amount_cents,
        category=e.category,  # type: ignore[arg-type]
        description=e.description,
        aid_application_id=e.aid_application_id,
    )


def expense_item(e: Expense) -> ExpenseItem:
    return ExpenseItem(
        date=dt.date.fromisoformat(e.date),
        amount_cents=e.amount_cents,
        category=e.category,
        aid_application_id=e.aid_application_id,
    )


def aid_out(session: Session, aid: AidApplication, today: dt.date) -> AidOut:
    linked = session.exec(select(Expense).where(Expense.aid_application_id == aid.id)).all()
    metrics = aid_metrics(
        AidDates(
            application_date=dt.date.fromisoformat(aid.application_date),
            resolution_date=_d(aid.resolution_date),
            payment_start_date=_d(aid.payment_start_date),
            retroactive_amount_cents=aid.retroactive_amount_cents,
            status=aid.status,
        ),
        [expense_item(e) for e in linked],
        today,
    )
    return AidOut(
        id=aid.id,  # type: ignore[arg-type]
        aid_type=aid.aid_type,  # type: ignore[arg-type]
        title=aid.title,
        application_date=dt.date.fromisoformat(aid.application_date),
        resolution_date=_d(aid.resolution_date),
        payment_start_date=_d(aid.payment_start_date),
        status=aid.status,  # type: ignore[arg-type]
        amount_granted_cents=aid.amount_granted_cents,
        amount_period=aid.amount_period,  # type: ignore[arg-type]
        retroactive_amount_cents=aid.retroactive_amount_cents,
        metrics=AidMetricsOut(
            wait_end=metrics.wait_end,
            wait_days=metrics.wait_days,
            is_waiting=metrics.is_waiting,
            cost_before_application_cents=metrics.cost_before_application_cents,
            cost_during_wait_cents=metrics.cost_during_wait_cents,
            cost_before_aid_cents=metrics.cost_before_aid_cents,
            net_cost_cents=metrics.net_cost_cents,
            linked_expenses=len(linked),
        ),
    )


def own_aid(session: Session, user: User, aid_id: int) -> AidApplication:
    aid = session.get(AidApplication, aid_id)
    if aid is None or aid.user_id != user.id:
        raise HTTPException(status_code=404, detail="not_found")
    return aid


def own_expense(session: Session, user: User, expense_id: int) -> Expense:
    expense = session.get(Expense, expense_id)
    if expense is None or expense.user_id != user.id:
        raise HTTPException(status_code=404, detail="not_found")
    return expense


def check_aid_link(session: Session, user: User, aid_id: int | None) -> None:
    if aid_id is not None:
        own_aid(session, user, aid_id)


def check_aid_dates(body: AidIn) -> None:
    if body.resolution_date and body.resolution_date < body.application_date:
        raise HTTPException(status_code=422, detail="resolution_before_application")
    if body.payment_start_date and body.payment_start_date < body.application_date:
        raise HTTPException(status_code=422, detail="payment_before_application")


# ── Expenses ────────────────────────────────────────────────────────


@router.get("/expenses", response_model=list[ExpenseOut])
def list_expenses(
    date_from: dt.date | None = Query(default=None, alias="from"),
    date_to: dt.date | None = Query(default=None, alias="to"),
    category: str | None = None,
    aid_application_id: int | None = None,
    user: User = Depends(essential),
    session: Session = Depends(get_session),
):
    query = select(Expense).where(Expense.user_id == user.id)
    if date_from:
        query = query.where(Expense.date >= date_from.isoformat())
    if date_to:
        query = query.where(Expense.date <= date_to.isoformat())
    if category:
        query = query.where(Expense.category == category)
    if aid_application_id is not None:
        query = query.where(Expense.aid_application_id == aid_application_id)
    rows = session.exec(query.order_by(col(Expense.date).desc(), col(Expense.id).desc())).all()
    return [expense_out(e) for e in rows]


@router.post("/expenses", response_model=ExpenseOut, status_code=201)
def create_expense(
    body: ExpenseIn, user: User = Depends(essential), session: Session = Depends(get_session)
):
    check_aid_link(session, user, body.aid_application_id)
    expense = Expense(
        user_id=user.id, **body.model_dump(exclude={"date"}), date=body.date.isoformat()
    )
    session.add(expense)
    session.commit()
    session.refresh(expense)
    return expense_out(expense)


@router.put("/expenses/{expense_id}", response_model=ExpenseOut)
def update_expense(
    expense_id: int,
    body: ExpenseIn,
    user: User = Depends(essential),
    session: Session = Depends(get_session),
):
    expense = own_expense(session, user, expense_id)
    check_aid_link(session, user, body.aid_application_id)
    for key, value in body.model_dump(exclude={"date"}).items():
        setattr(expense, key, value)
    expense.date = body.date.isoformat()
    expense.updated_at = utc_now_iso()
    session.add(expense)
    session.commit()
    session.refresh(expense)
    return expense_out(expense)


@router.delete("/expenses/{expense_id}")
def delete_expense(
    expense_id: int, user: User = Depends(essential), session: Session = Depends(get_session)
):
    session.delete(own_expense(session, user, expense_id))
    session.commit()
    return {"ok": True}


# ── Aid applications ────────────────────────────────────────────────


def _aid_values(body: AidIn) -> dict[str, object]:
    values = body.model_dump()
    for key in ("application_date", "resolution_date", "payment_start_date"):
        values[key] = values[key].isoformat() if values[key] else None
    return values


@router.get("/aid-applications", response_model=list[AidOut])
def list_aids(user: User = Depends(essential), session: Session = Depends(get_session)):
    today = user_today(session, user)
    rows = session.exec(
        select(AidApplication)
        .where(AidApplication.user_id == user.id)
        .order_by(col(AidApplication.application_date).desc())
    ).all()
    return [aid_out(session, a, today) for a in rows]


@router.post("/aid-applications", response_model=AidOut, status_code=201)
def create_aid(
    body: AidIn, user: User = Depends(essential), session: Session = Depends(get_session)
):
    check_aid_dates(body)
    aid = AidApplication(user_id=user.id, **_aid_values(body))
    session.add(aid)
    session.commit()
    session.refresh(aid)
    return aid_out(session, aid, user_today(session, user))


@router.get("/aid-applications/{aid_id}", response_model=AidOut)
def get_aid(aid_id: int, user: User = Depends(essential), session: Session = Depends(get_session)):
    return aid_out(session, own_aid(session, user, aid_id), user_today(session, user))


@router.put("/aid-applications/{aid_id}", response_model=AidOut)
def update_aid(
    aid_id: int,
    body: AidIn,
    user: User = Depends(essential),
    session: Session = Depends(get_session),
):
    check_aid_dates(body)
    aid = own_aid(session, user, aid_id)
    for key, value in _aid_values(body).items():
        setattr(aid, key, value)
    aid.updated_at = utc_now_iso()
    session.add(aid)
    session.commit()
    session.refresh(aid)
    return aid_out(session, aid, user_today(session, user))


@router.delete("/aid-applications/{aid_id}")
def delete_aid(
    aid_id: int, user: User = Depends(essential), session: Session = Depends(get_session)
):
    session.delete(own_aid(session, user, aid_id))
    session.commit()
    return {"ok": True}


# ── Summary ─────────────────────────────────────────────────────────


@router.get("/costs/summary")
def costs_summary(
    date_from: dt.date | None = Query(default=None, alias="from"),
    date_to: dt.date | None = Query(default=None, alias="to"),
    user: User = Depends(essential),
    session: Session = Depends(get_session),
):
    today = user_today(session, user)
    start = date_from or today - dt.timedelta(days=365)  # default: last 12 months
    end = date_to or today
    expenses = session.exec(select(Expense).where(Expense.user_id == user.id)).all()
    summary = summarize([expense_item(e) for e in expenses], start, end)

    aids = [
        aid_out(session, a, today)
        for a in session.exec(select(AidApplication).where(AidApplication.user_id == user.id))
    ]
    waiting = [a for a in aids if a.metrics.is_waiting and a.metrics.cost_before_aid_cents > 0]
    headline = max(waiting, key=lambda a: a.metrics.net_cost_cents, default=None)
    pending_linked = sum(a.metrics.cost_during_wait_cents for a in aids if a.metrics.is_waiting)

    return {
        "from": start,
        "to": end,
        "total_cents": summary.total_cents,
        "by_category": [{"category": k, "amount_cents": v} for k, v in summary.by_category.items()],
        "by_month": [{"month": k, "amount_cents": v} for k, v in summary.by_month.items()],
        "pending_aid_linked_cents": pending_linked,
        "headline": None
        if headline is None
        else {
            "aid_id": headline.id,
            "aid_type": headline.aid_type,
            "title": headline.title,
            "net_cost_cents": headline.metrics.net_cost_cents,
            "wait_days": headline.metrics.wait_days,
        },
    }
