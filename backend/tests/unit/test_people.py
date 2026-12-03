"""The name shown for a person: their display name, or their email if it's empty."""

import pytest
from sqlalchemy import create_engine, literal, select

from app.core.people import display_name


@pytest.mark.parametrize(
    ("name", "email", "shown"),
    [
        ("Jane Park", "jane.park@example.com", "Jane Park"),
        ("", "alex.morgan@example.com", "alex.morgan@example.com"),
    ],
)
def test_the_display_name_or_the_email(name, email, shown):
    engine = create_engine("sqlite://")
    with engine.connect() as conn:
        assert conn.execute(select(display_name(literal(name), literal(email)))).scalar_one() == shown
    engine.dispose()
