from typing import Literal

from app.core.people import Person
from app.core.schemas import Model, UtcDateTime


class HistoryEntry(Model):
    """One line of a record's history: a save that changed it, or its being added."""

    action: Literal["added", "changed"]
    at: UtcDateTime
    by: Person | None
    # The fields the save changed, by their names in the API, in the form's order.
    # Empty for "added".
    fields: list[str]
