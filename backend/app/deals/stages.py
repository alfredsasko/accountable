"""Stages and the figures worked out from a deal. Pure functions, no database."""

from datetime import date
from typing import Literal

Stage = Literal["new", "qualified", "proposal", "negotiation", "won", "lost"]

STAGES: list[Stage] = ["new", "qualified", "proposal", "negotiation", "won", "lost"]
OPEN_STAGES = ["new", "qualified", "proposal", "negotiation"]
CLOSED_STAGES = ["won", "lost"]

USUAL_PROBABILITY = {
    "new": 10,
    "qualified": 25,
    "proposal": 50,
    "negotiation": 75,
    "won": 100,
    "lost": 0,
}


def is_open(stage: str) -> bool:
    return stage in OPEN_STAGES


def days_late(stage: str, close_date: date | None, today: date) -> int | None:
    """Days past the close date for an open deal, or None if it isn't late."""
    if not is_open(stage) or close_date is None or close_date >= today:
        return None
    return (today - close_date).days


def is_late(stage: str, close_date: date | None, today: date) -> bool:
    return days_late(stage, close_date, today) is not None


def set_by_hand(stage: str, probability: int) -> bool:
    """True when the probability differs from the stage's usual one."""
    return probability != USUAL_PROBABILITY[stage]


def round_cents(hundredths: int) -> int:
    """Round a whole number of hundredths to whole units, half up."""
    return (hundredths + 50) // 100


def expected_revenue(value: int, probability: int) -> int:
    """One deal: value x probability / 100, rounded half up."""
    return round_cents(value * probability)


def total_expected_revenue(deals: list[tuple[int, int]]) -> int:
    """A total over (value, probability) pairs: add up first, then round once."""
    return round_cents(sum(value * probability for value, probability in deals))
