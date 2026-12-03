"""The text the top bar's search looks for."""

import pytest

from app.search.service import search, search_text


def test_the_text_is_trimmed_and_lowercased():
    assert search_text("  Acme Freight ") == "acme freight"
    assert search_text("ÄGIR") == "ägir"


@pytest.mark.parametrize("q", ["", "   ", "\t\n"])
def test_empty_text_means_no_search(q):
    assert search_text(q) is None

    class NoDatabase:
        def execute(self, *_args):
            pytest.fail("Searched the database")

    results = search(NoDatabase(), q)  # ty: ignore[invalid-argument-type]
    assert results.model_dump() == {"organizations": [], "contacts": [], "deals": []}
