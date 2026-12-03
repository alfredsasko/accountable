"""Errors the services raise, and Pydantic's errors as {field: message}.
main.py turns both into HTTP answers."""

from collections.abc import Sequence
from typing import Any


class NotFound(Exception):
    """An unknown id. Answers 404 with {"detail": "Deal not found"}."""

    def __init__(self, what: str):
        super().__init__(f"{what} not found")
        self.detail = f"{what} not found"


class Invalid(Exception):
    """Bad input found by a service. Answers 422 with {"errors": {field: message}}."""

    def __init__(self, errors: dict[str, str]):
        super().__init__(str(errors))
        self.errors = errors


def _message(error: dict[str, Any]) -> str:
    kind = error.get("type", "")
    ctx = error.get("ctx") or {}
    if kind == "missing":
        field = str(error.get("loc", ("",))[-1])
        return f"{LABELS.get(field, 'This field')} is required."
    if kind == "value_error":
        # Our own validators raise ValueError with a finished message.
        return str(ctx.get("error", error.get("msg", "")))
    if kind in ("int_type", "int_parsing", "int_from_float"):
        return "Enter a whole number."
    if kind == "greater_than_equal":
        return f"Enter {ctx.get('ge')} or more."
    if kind == "less_than_equal":
        return f"Enter {ctx.get('le'):,} or less."
    if kind in ("date_type", "date_parsing", "date_from_datetime_parsing", "date_from_datetime_inexact"):
        return "Enter a date as YYYY-MM-DD."
    if kind in ("datetime_type", "datetime_parsing", "datetime_from_date_parsing"):
        return "Enter a date and time."
    if kind in ("literal_error", "enum"):
        return f"Choose one of: {ctx.get('expected', '')}."
    if kind == "extra_forbidden":
        return "This field isn't allowed."
    return str(error.get("msg", "This value isn't valid."))


def field_errors(errors: Sequence[dict[str, Any]]) -> dict[str, str]:
    """{field: message}, with the first message for each field."""
    result: dict[str, str] = {}
    for error in errors:
        loc = [str(part) for part in error.get("loc", ()) if part not in ("body", "query", "path")]
        field = ".".join(loc) or "request"
        result.setdefault(field, _message(error))
    return result


# Labels for "X is required." when a field is missing altogether.
LABELS = {
    "name": "Name",
    "value": "Value",
    "stage": "Stage",
    "organization_id": "Organization",
    "description": "Description",
    "occurred_at": "When",
    "type": "Type",
    "index": "Index",
}
