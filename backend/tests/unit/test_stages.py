from datetime import date

from app.deals.stages import (
    USUAL_PROBABILITY,
    days_late,
    expected_revenue,
    is_late,
    is_open,
    set_by_hand,
    total_expected_revenue,
)

TODAY = date(2026, 11, 19)


def test_usual_probabilities():
    assert USUAL_PROBABILITY == {
        "new": 10,
        "qualified": 25,
        "proposal": 50,
        "negotiation": 75,
        "won": 100,
        "lost": 0,
    }


def test_open_stages():
    assert [s for s in USUAL_PROBABILITY if is_open(s)] == ["new", "qualified", "proposal", "negotiation"]


def test_late_means_open_with_a_past_close_date():
    assert is_late("proposal", date(2026, 11, 14), TODAY)
    assert not is_late("proposal", TODAY, TODAY)
    assert not is_late("proposal", date(2026, 11, 20), TODAY)


def test_never_late_with_no_close_date_or_once_closed():
    assert not is_late("new", None, TODAY)
    assert not is_late("won", date(2026, 1, 1), TODAY)
    assert not is_late("lost", date(2026, 1, 1), TODAY)


def test_days_late():
    assert days_late("negotiation", date(2026, 11, 17), TODAY) == 2
    assert days_late("qualified", date(2026, 11, 18), TODAY) == 1
    assert days_late("new", date(2025, 11, 19), TODAY) == 365
    assert days_late("new", TODAY, TODAY) is None
    assert days_late("won", date(2026, 11, 1), TODAY) is None


def test_set_by_hand():
    assert not set_by_hand("proposal", 50)
    assert set_by_hand("proposal", 40)
    assert set_by_hand("negotiation", 90)
    assert not set_by_hand("won", 100)


def test_expected_revenue_rounds_half_up():
    assert expected_revenue(10_000, 25) == 2_500
    assert expected_revenue(1, 50) == 1  # 0.5 rounds up
    assert expected_revenue(3, 50) == 2  # 1.5 rounds up
    assert expected_revenue(5, 50) == 3  # 2.5 rounds up, where round() would give 2
    assert expected_revenue(1, 49) == 0
    assert expected_revenue(12_345, 33) == 4_074  # 4073.85
    assert expected_revenue(0, 75) == 0


def test_a_total_rounds_once_at_the_end():
    # Each is 0.5. Rounded one by one they'd make 3; added first they make 1.5, so 2.
    deals = [(1, 50), (1, 50), (1, 50)]
    assert sum(expected_revenue(v, p) for v, p in deals) == 3
    assert total_expected_revenue(deals) == 2
    assert total_expected_revenue([]) == 0
    assert total_expected_revenue([(38_000, 10), (21_000, 90)]) == 22_700
