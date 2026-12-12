"""Saved filter views: personal by default, shared only by owners and admins, never a path or a script."""
from tests.test_campus_service_roles import ROOT, service_campus  # noqa: F401  (fixture)


def _url(c):
    return f"{ROOT}/{c['iid']}/saved-views"


def test_a_view_is_kept_for_its_owner_and_replaced_by_name(service_campus, client, as_user):
    c = service_campus
    as_user(c["finance"])
    made = client.post(_url(c), json={"page": "finance", "name": "Overdue 60+", "query": "?age=over_60&q=raj"})
    assert made.status_code == 201, made.text
    assert made.json()["query"] == "age=over_60&q=raj" and made.json()["shared"] is False
    again = client.post(_url(c), json={"page": "finance", "name": "Overdue 60+", "query": "age=days_91_plus"})
    assert again.json()["id"] == made.json()["id"]  # same name replaces, not duplicates
    listed = client.get(_url(c) + "?page=finance").json()
    assert [(v["name"], v["query"], v["mine"]) for v in listed] == [("Overdue 60+", "age=days_91_plus", True)]
    assert client.get(_url(c) + "?page=hostel").json() == []
    # Someone else sees none of it.
    as_user(c["warden"])
    assert client.get(_url(c) + "?page=finance").json() == []


def test_only_owners_and_admins_share_and_only_they_remove_a_shared_view(service_campus, client, as_user):
    c = service_campus
    as_user(c["finance"])
    assert client.post(_url(c), json={"page": "finance", "name": "All", "query": "", "shared": True}).status_code == 403
    as_user(c["owner"])
    shared = client.post(_url(c), json={"page": "finance", "name": "Month end", "query": "age=days_31_60", "shared": True}).json()
    as_user(c["finance"])
    seen = client.get(_url(c) + "?page=finance").json()
    assert [(v["name"], v["mine"], v["shared"]) for v in seen] == [("Month end", False, True)]
    assert client.delete(f"{_url(c)}/{shared['id']}").status_code == 403  # visible, but not theirs to remove
    as_user(c["owner"])
    assert client.delete(f"{_url(c)}/{shared['id']}").status_code == 200
    assert client.get(_url(c) + "?page=finance").json() == []


def test_a_private_view_is_invisible_to_others_even_by_id(service_campus, client, as_user):
    c = service_campus
    as_user(c["finance"])
    mine = client.post(_url(c), json={"page": "finance", "name": "Mine", "query": "q=a"}).json()
    as_user(c["owner"])
    assert client.delete(f"{_url(c)}/{mine['id']}").status_code == 404
    as_user(c["finance"])
    assert client.delete(f"{_url(c)}/{mine['id']}").status_code == 200


def test_a_view_cannot_carry_a_path_a_host_or_too_much(service_campus, client, as_user):
    c = service_campus
    as_user(c["finance"])
    good = {"page": "finance", "name": "x"}
    assert client.post(_url(c), json={**good, "query": "next=https://evil.example"}).status_code == 201  # a value is only data...
    saved = client.get(_url(c) + "?page=finance").json()[0]
    assert "/" not in saved["query"].replace("%2F", "")  # ...and is stored encoded, never as a link
    assert client.post(_url(c), json={**good, "name": "y", "query": "Bad-Key=1"}).status_code == 422
    assert client.post(_url(c), json={**good, "name": "z", "query": "&".join(f"k{i}=1" for i in range(13)).replace("k", "k_")}).status_code == 422
    assert client.post(_url(c), json={"page": "../../etc", "name": "p", "query": ""}).status_code == 422
    assert client.post(_url(c), json={**good, "name": "   ", "query": ""}).status_code == 422
    as_user(c["finance"])
    for i in range(19):
        assert client.post(_url(c), json={"page": "finance", "name": f"v{i}", "query": ""}).status_code == 201
    assert client.post(_url(c), json={"page": "finance", "name": "one too many", "query": ""}).status_code == 409
