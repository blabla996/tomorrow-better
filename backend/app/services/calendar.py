"""Agenda helpers (SPEC §5). Pure functions."""

from datetime import date, datetime, timedelta


def build_ics(
    uid: str,
    title: str,
    day: date,
    start_time: str | None,
    duration_min: int | None,
    tz_name: str,
    stamp_utc: datetime,
) -> str:
    """A minimal iCalendar file with one event, so any calendar app can import it."""

    def esc(text: str) -> str:
        return (
            text.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")
        )

    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Mejorate//Agenda//ES",
        "CALSCALE:GREGORIAN",
        "BEGIN:VEVENT",
        f"UID:{uid}",
        f"DTSTAMP:{stamp_utc.strftime('%Y%m%dT%H%M%SZ')}",
        f"SUMMARY:{esc(title)}",
    ]
    if start_time is None:
        lines.append(f"DTSTART;VALUE=DATE:{day.strftime('%Y%m%d')}")
        lines.append(f"DTEND;VALUE=DATE:{(day + timedelta(days=1)).strftime('%Y%m%d')}")
    else:
        hour, minute = (int(p) for p in start_time.split(":"))
        start = datetime(day.year, day.month, day.day, hour, minute)
        end = start + timedelta(minutes=duration_min or 60)
        lines.append(f"DTSTART;TZID={tz_name}:{start.strftime('%Y%m%dT%H%M%S')}")
        lines.append(f"DTEND;TZID={tz_name}:{end.strftime('%Y%m%dT%H%M%S')}")
    lines += ["END:VEVENT", "END:VCALENDAR"]
    return "\r\n".join(lines) + "\r\n"
