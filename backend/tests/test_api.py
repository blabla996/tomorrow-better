"""API tests: consents (SPEC §7.6), check-ins (§1.4), agenda (§5.5), account deletion."""

from datetime import date, timedelta

from sqlmodel import Session, select

from app.db import engine
from app.models import ConsentRecord, DailyCheckin, Event, User, WearableWindow
from tests.conftest import register

API = "/api/v1"
FULL = {
    "mode": "full",
    "overall": 3,
    "fatigue": 2,
    "sleep_quality": 1,
    "stress": 2,
    "activity": 1,
    "symptoms": ["tingling"],
}


def today() -> str:
    from app.timeutils import local_today

    return local_today("Europe/Madrid").isoformat()


def test_protected_endpoints_need_their_consent(client):
    register(client, consents=())
    for method, path in [
        ("get", "/symptoms/catalog"),
        ("get", f"/checkins?from={today()}&to={today()}"),
        ("get", "/streak"),
        ("get", "/events"),
        ("get", "/expenses"),
        ("get", "/costs/summary"),
        ("get", "/me/export"),
    ]:
        response = getattr(client, method)(API + path)
        assert response.status_code == 403, path
        assert response.json() == {"detail": "consent_required", "scope": "essential"}

    client.put(f"{API}/consents/essential", json={"granted": True})
    assert client.get(f"{API}/weather/tomorrow").json()["scope"] == "weather_location"
    assert client.get(f"{API}/rewards").json()["scope"] == "reward_program"


def test_unauthenticated_is_401(client):
    assert client.get(f"{API}/me").status_code == 401


def test_consent_records_are_append_only(client):
    user_id = register(client, consents=("essential", "reward_program"))
    client.put(f"{API}/consents/reward_program", json={"granted": False})
    with Session(engine) as session:
        rows = session.exec(
            select(ConsentRecord).where(
                ConsentRecord.user_id == user_id, ConsentRecord.scope == "reward_program"
            )
        ).all()
    assert [r.granted for r in rows] == [True, False]
    assert client.get(f"{API}/consents").json()["reward_program"] is False


def test_essential_cannot_be_revoked(client):
    register(client)
    assert client.put(f"{API}/consents/essential", json={"granted": False}).status_code == 400


def test_checkin_upsert_does_not_duplicate_and_pays_once(client):
    register(client, consents=("essential", "reward_program"))
    first = client.put(f"{API}/checkins/{today()}", json=FULL)
    assert first.status_code == 200, first.text
    assert first.json()["reward_cents"] == 100
    assert first.json()["streak"]["streak_days"] == 1

    second = client.put(f"{API}/checkins/{today()}", json={**FULL, "overall": 4})
    assert second.json()["reward_cents"] == 0  # editing does not pay again
    rows = client.get(f"{API}/checkins?from={today()}&to={today()}").json()
    assert len(rows) == 1
    assert rows[0]["overall"] == 4
    assert client.get(f"{API}/rewards").json()["total_cents"] == 100


def test_minimal_checkin_counts(client):
    register(client, consents=("essential", "reward_program"))
    response = client.put(f"{API}/checkins/{today()}", json={"mode": "minimal"})
    assert response.status_code == 200
    assert response.json()["message_key"] == "checkin.thanks_hard"
    assert response.json()["reward_cents"] == 100


def test_full_checkin_needs_all_answers(client):
    register(client)
    response = client.put(f"{API}/checkins/{today()}", json={"mode": "full", "overall": 3})
    assert response.status_code == 422


def test_retroactive_checkin_does_not_pay(client):
    register(client, consents=("essential", "reward_program"))
    old_day = (date.fromisoformat(today()) - timedelta(days=5)).isoformat()
    response = client.put(f"{API}/checkins/{old_day}", json=FULL)
    assert response.json()["reward_cents"] == 0


def test_previous_checkin_for_same_as_yesterday(client):
    register(client)
    yesterday = (date.fromisoformat(today()) - timedelta(days=1)).isoformat()
    client.put(f"{API}/checkins/{yesterday}", json=FULL)
    previous = client.get(f"{API}/checkins/previous?date={today()}").json()
    assert previous["overall"] == 3
    assert previous["symptoms"] == ["tingling"]


def test_events_are_private_to_each_user(client):
    register(client, email="ana@example.com")
    created = client.post(
        f"{API}/events",
        json={"title": "Pilates", "event_type": "class", "date": today(), "start_time": "10:00"},
    )
    assert created.status_code == 201
    event_id = created.json()["id"]
    moved = client.patch(f"{API}/events/{event_id}", json={"status": "cancelled"})
    assert moved.json()["status"] == "cancelled"

    client.cookies.clear()
    register(client, email="luis@example.com")
    assert client.get(f"{API}/events").json() == []
    assert client.patch(f"{API}/events/{event_id}", json={"status": "confirmed"}).status_code == 404


def test_event_ics_download(client):
    register(client)
    event_id = client.post(
        f"{API}/events",
        json={"title": "Fisio", "event_type": "therapy", "date": today(), "start_time": "18:00"},
    ).json()["id"]
    response = client.get(f"{API}/events/{event_id}/ics")
    assert response.status_code == 200
    assert "BEGIN:VEVENT" in response.text
    assert "SUMMARY:Fisio" in response.text


def test_costs_headline(client):
    register(client)
    applied = (date.fromisoformat(today()) - timedelta(days=100)).isoformat()
    aid = client.post(
        f"{API}/aid-applications",
        json={
            "aid_type": "dependency",
            "title": "Dependencia",
            "application_date": applied,
            "status": "in_review",
        },
    ).json()
    for _ in range(2):
        client.post(
            f"{API}/expenses",
            json={
                "date": today(),
                "amount_cents": 4500,
                "category": "physiotherapy",
                "aid_application_id": aid["id"],
            },
        )
    summary = client.get(f"{API}/costs/summary").json()
    assert summary["total_cents"] == 9000
    assert summary["headline"]["net_cost_cents"] == 9000
    assert summary["headline"]["wait_days"] == 100


def test_delete_account_removes_everything(client):
    user_id = register(client, consents=("essential", "reward_program"))
    client.put(f"{API}/checkins/{today()}", json=FULL)
    client.post(f"{API}/events", json={"title": "Cita", "event_type": "medical", "date": today()})
    assert client.delete(f"{API}/me").status_code == 200
    with Session(engine) as session:
        assert session.get(User, user_id) is None
        assert session.exec(select(DailyCheckin).where(DailyCheckin.user_id == user_id)).all() == []
        assert session.exec(select(Event).where(Event.user_id == user_id)).all() == []
        assert (
            session.exec(select(ConsentRecord).where(ConsentRecord.user_id == user_id)).all() == []
        )


def test_demo_weather_alert(client):
    register(client, consents=("essential", "weather_location"))
    with Session(engine) as session:
        user = session.exec(select(User)).first()
        user.is_demo = True
        session.add(user)
        session.commit()
    client.put(
        f"{API}/profile/location",
        json={"municipality": "Sevilla", "latitude": 37.388912, "longitude": -5.982331},
    )
    data = client.get(f"{API}/weather/tomorrow").json()
    assert data["available"] is True
    assert {"code": "temp_up", "value": 8} in data["alerts"]


# ── Wristband and prediction (SPEC §4) ──────────────────────────────


def test_wearable_needs_its_consent(client):
    register(client)
    for method, path in [("get", "/wearable"), ("post", "/wearable/demo")]:
        response = getattr(client, method)(API + path)
        assert response.status_code == 403, path
        assert response.json()["scope"] == "wearable"


def test_connect_demo_wearable_and_revoke_deletes_readings(client):
    user_id = register(client, consents=("essential", "wearable"))
    assert client.get(f"{API}/wearable").json()["connected"] is False
    status = client.post(f"{API}/wearable/demo").json()
    assert status["connected"] is True and status["readings"] > 0
    client.put(f"{API}/consents/wearable", json={"granted": False})
    with Session(engine) as session:
        rows = session.exec(select(WearableWindow).where(WearableWindow.user_id == user_id))
        assert rows.all() == []


def test_disconnect_wearable(client):
    register(client, consents=("essential", "wearable"))
    client.post(f"{API}/wearable/demo")
    client.delete(f"{API}/wearable")
    assert client.get(f"{API}/wearable").json() == {
        "connected": False,
        "source": None,
        "readings": 0,
        "latest": None,
    }


def test_delete_account_removes_wearable_readings(client):
    user_id = register(client, consents=("essential", "wearable"))
    client.post(f"{API}/wearable/demo")
    client.delete(f"{API}/me")
    with Session(engine) as session:
        rows = session.exec(select(WearableWindow).where(WearableWindow.user_id == user_id))
        assert rows.all() == []


def test_prediction_without_data(client):
    register(client)
    data = client.get(f"{API}/prediction/tomorrow").json()
    assert data["level"] == "very_low"
    assert data["has_today_data"] is False
    assert [r["code"] for r in data["reasons"]] == ["no_today_data"]


def test_prediction_uses_todays_checkin(client):
    register(client)
    client.put(f"{API}/checkins/{today()}", json={**FULL, "fatigue": 4})
    data = client.get(f"{API}/prediction/tomorrow").json()
    assert data["level"] == "very_high"
    assert data["reasons"][0] == {"code": "checkin_today", "params": {"fatigue": 4}}


def test_demo_user_prediction_explains_the_temperature_rise(client):
    from app.config import settings
    from scripts.seed_demo import seed

    seed()
    client.post(
        f"{API}/auth/login",
        json={"email": settings.demo_email, "password": settings.demo_password},
    )
    data = client.get(f"{API}/prediction/tomorrow").json()
    reasons = {r["code"]: r["params"] for r in data["reasons"]}
    assert reasons["factor_sensitive"]["factor"] == "temp_rise"
    assert reasons["factor_sensitive"]["value"] == 8
    assert (reasons["factor_sensitive"]["hits"], reasons["factor_sensitive"]["total"]) == (6, 8)
    assert data["level"] in ("high", "very_high")
    assert "wearable_today" in reasons
    assert [x["factor"] for x in data["learned"]] == ["temp_rise"]
