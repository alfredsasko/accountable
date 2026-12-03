"""GET /api/search: organizations, contacts and deals by part of their name."""


def names(results: dict, kind: str) -> list[str]:
    return [r["name"] for r in results[kind]]


def test_part_of_a_name_in_any_case(api):
    api.org("Acme Freight")
    api.org("Big Acme Holdings")
    api.org("Northwind")
    for q in ("acme", "ACME", "Acme", "cMe"):
        assert names(api.get(f"/search?q={q}"), "organizations") == ["Acme Freight", "Big Acme Holdings"], q


def test_letters_beyond_a_to_z_ignore_case_too(api):
    api.org("Ägir Shipping")
    api.contact("Zoë Ångström")
    assert names(api.get("/search?q=ÄGIR"), "organizations") == ["Ägir Shipping"]
    assert names(api.get("/search?q=ägir"), "organizations") == ["Ägir Shipping"]
    assert names(api.get("/search?q=ÅNGSTRÖM"), "contacts") == ["Zoë Ångström"]


def test_percent_and_underscore_are_plain_characters_and_end_spaces_are_ignored(api):
    api.org("100% Organic")
    api.org("1000 Organic")
    api.org("snake_case Ltd")
    api.org("snakeXcase Ltd")
    assert names(api.get("/search?q=0%25"), "organizations") == ["100% Organic"]
    assert names(api.get("/search?q=e_c"), "organizations") == ["snake_case Ltd"]
    assert names(api.get("/search?q=%20%20snake_case%20"), "organizations") == ["snake_case Ltd"]


def test_up_to_five_of_each_with_names_starting_with_the_text_first(api):
    for name in ["Zeta Acme", "Acme Zulu", "Beta Acme", "acme Alpha", "Gamma Acme", "Delta Acme", "Acme Mid"]:
        api.org(name)
    assert names(api.get("/search?q=acme"), "organizations") == [
        "acme Alpha",
        "Acme Mid",
        "Acme Zulu",
        "Beta Acme",
        "Delta Acme",
    ]


def test_each_result_has_what_its_row_shows(api):
    org = api.org("Acme Freight", industry="Logistics")
    contact = api.contact("Dana Acme", organization_id=org["id"])
    loner = api.contact("Acme Solo")
    deal = api.deal("Acme renewal", org["id"], stage="negotiation")
    results = api.get("/search?q=acme")
    assert results["organizations"] == [{"id": org["id"], "name": "Acme Freight", "industry": "Logistics"}]
    assert results["contacts"] == [
        {"id": loner["id"], "name": "Acme Solo", "organization": None},
        {"id": contact["id"], "name": "Dana Acme", "organization": {"id": org["id"], "name": "Acme Freight"}},
    ]
    assert results["deals"] == [
        {
            "id": deal["id"],
            "name": "Acme renewal",
            "organization": {"id": org["id"], "name": "Acme Freight"},
            "stage": "negotiation",
        }
    ]


def test_empty_text_finds_nothing(api):
    api.org("Acme Freight")
    assert api.get("/search?q=%20") == {"organizations": [], "contacts": [], "deals": []}
    assert api.get("/search") == {"organizations": [], "contacts": [], "deals": []}


def test_a_record_added_a_moment_ago_is_found(sample_api):
    assert names(sample_api.get("/search?q=Quokka"), "deals") == []
    org = sample_api.get("/organizations")[0]
    sample_api.deal("Quokka pilot", org["id"])
    assert names(sample_api.get("/search?q=quokka"), "deals") == ["Quokka pilot"]
