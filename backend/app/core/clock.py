"""The only place the backend reads the time.

now() is a timezone-aware UTC datetime. today() is the computer's local date.
The clock can start at a given local moment and run on from there
(ACCOUNTABLE_NOW), or be frozen at one moment (the pytest fixtures).
"""

from datetime import date, datetime, timedelta, timezone

_offset = timedelta(0)
_frozen: datetime | None = None


def _real_now() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(moment: datetime) -> datetime:
    # A naive moment is local time, as ACCOUNTABLE_NOW says.
    if moment.tzinfo is None:
        moment = moment.astimezone()
    return moment.astimezone(timezone.utc)


def start_at(moment: datetime | None) -> None:
    """Start the clock at a moment and let it run on. None means the real time."""
    global _offset, _frozen
    _frozen = None
    _offset = _as_utc(moment) - _real_now() if moment is not None else timedelta(0)


def freeze_at(moment: datetime) -> None:
    """Stop the clock at one moment, for tests."""
    global _offset, _frozen
    _offset = timedelta(0)
    _frozen = _as_utc(moment)


def now() -> datetime:
    """The current time in UTC, to the second."""
    current = _frozen if _frozen is not None else _real_now() + _offset
    return current.replace(microsecond=0)


def today() -> date:
    """The computer's local date."""
    return now().astimezone().date()
