"""Every GET call answers in under 200 ms with the sample data."""

import time

import pytest

LIMIT_MS = 200


@pytest.fixture
def paths(sample_api):
    org = sample_api.get("/organizations")[0]["id"]
    contact = max(sample_api.get("/contacts"), key=lambda c: len(sample_api.get(f"/contacts/{c['id']}")["deals"]))["id"]
    deal = sample_api.get("/deals")[0]["id"]
    result = [
        "/meta",
        "/organizations",
        f"/organizations/{org}",
        f"/organizations/{org}/delete-preview",
        "/contacts",
        "/contacts?status=customer",
        f"/contacts/{contact}",
        f"/contacts/{contact}/timeline",
        f"/contacts/{contact}/delete-preview",
        "/deals",
        f"/deals/{deal}",
        f"/deals/{deal}/timeline",
        f"/deals/{deal}/delete-preview",
        "/pipeline",
    ]
    for period in ("qtd", "ytd", "last_quarter", "last_year"):
        for follow_ups in ("week", "month", "quarter"):
            result.append(f"/dashboard?period={period}&follow_ups={follow_ups}")
    return result


def test_every_get_answers_in_under_200_ms(sample_client, paths):
    slow = {}
    for path in paths:
        sample_client.get(f"/api{path}")  # warm up
        started = time.perf_counter()
        response = sample_client.get(f"/api{path}")
        elapsed = (time.perf_counter() - started) * 1000
        assert response.status_code == 200, path
        if elapsed >= LIMIT_MS:
            slow[path] = round(elapsed)
    assert slow == {}
