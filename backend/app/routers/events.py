"""The app's own agenda (SPEC §5)."""

import datetime as dt

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlmodel import Session, col, select

from app.consent import require_consent
from app.db import get_session
from app.models import Event, User
from app.queries import get_profile, user_today
from app.schemas import EventIn, EventOut, EventPatch
from app.services.calendar import build_ics
from app.timeutils import utc_now, utc_now_iso

router = APIRouter(prefix="/events", tags=["events"])
essential = require_consent("essential")


def to_out(event: Event) -> EventOut:
    return EventOut(
        id=event.id,  # type: ignore[arg-type]
        title=event.title,
        event_type=event.event_type,  # type: ignore[arg-type]
        date=dt.date.fromisoformat(event.date),
        start_time=event.start_time,
        duration_min=event.duration_min,
        status=event.status,  # type: ignore[arg-type]
    )


def own_event(session: Session, user: User, event_id: int) -> Event:
    event = session.get(Event, event_id)
    if event is None or event.user_id != user.id:
        raise HTTPException(status_code=404, detail="not_found")
    return event


@router.get("", response_model=list[EventOut])
def list_events(
    date_from: dt.date | None = Query(default=None, alias="from"),
    date_to: dt.date | None = Query(default=None, alias="to"),
    user: User = Depends(essential),
    session: Session = Depends(get_session),
):
    today = user_today(session, user)
    start = date_from or today
    end = date_to or today + dt.timedelta(days=7)
    rows = session.exec(
        select(Event)
        .where(
            Event.user_id == user.id,
            Event.date >= start.isoformat(),
            Event.date <= end.isoformat(),
        )
        .order_by(col(Event.date), col(Event.start_time))
    ).all()
    return [to_out(e) for e in rows]


@router.post("", response_model=EventOut, status_code=201)
def create_event(
    body: EventIn, user: User = Depends(essential), session: Session = Depends(get_session)
):
    event = Event(
        user_id=user.id,
        title=body.title.strip(),
        event_type=body.event_type,
        date=body.date.isoformat(),
        start_time=body.start_time,
        duration_min=body.duration_min if body.start_time else None,
    )
    session.add(event)
    session.commit()
    session.refresh(event)
    return to_out(event)


@router.patch("/{event_id}", response_model=EventOut)
def patch_event(
    event_id: int,
    body: EventPatch,
    user: User = Depends(essential),
    session: Session = Depends(get_session),
):
    event = own_event(session, user, event_id)
    if body.date is not None:
        event.date = body.date.isoformat()
    if body.status is not None:
        event.status = body.status
    event.updated_at = utc_now_iso()
    session.add(event)
    session.commit()
    session.refresh(event)
    return to_out(event)


@router.delete("/{event_id}")
def delete_event(
    event_id: int, user: User = Depends(essential), session: Session = Depends(get_session)
):
    session.delete(own_event(session, user, event_id))
    session.commit()
    return {"ok": True}


@router.get("/{event_id}/ics")
def event_ics(
    event_id: int, user: User = Depends(essential), session: Session = Depends(get_session)
):
    event = own_event(session, user, event_id)
    content = build_ics(
        uid=f"event-{event.id}@mejorate",
        title=event.title,
        day=dt.date.fromisoformat(event.date),
        start_time=event.start_time,
        duration_min=event.duration_min,
        tz_name=get_profile(session, user.id).timezone,
        stamp_utc=utc_now(),
    )
    return Response(
        content=content,
        media_type="text/calendar; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="actividad-{event.id}.ics"'},
    )
