from fastapi.testclient import TestClient

from makanna_ai.main import app

client = TestClient(app)


def test_live() -> None:
    assert client.get("/health/live").json() == {"status": "ok"}


def test_problem_details() -> None:
    res = client.get("/nope")
    assert res.status_code == 404
    assert res.headers["content-type"].startswith("application/problem+json")
    assert res.json()["status"] == 404
