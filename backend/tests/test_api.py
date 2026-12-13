from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health():
    r = client.get("/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"


def test_solve_rejects_bad_input():
    r = client.post("/solve", json={"problem": "", "topic": "DP", "difficulty": "Easy", "time_taken": 5})
    assert r.status_code == 422


def test_calendar_schedule_requires_items_and_connection(monkeypatch):
    from app.routes import calendar as cal

    monkeypatch.setattr(cal, "is_connected", lambda: False)
    assert client.post("/calendar/schedule", json={"items": []}).status_code == 400
    r = client.post("/calendar/schedule", json={"items": [{"title": "Coin Change"}]})
    assert r.status_code == 409
