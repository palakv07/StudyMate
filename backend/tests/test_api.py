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


def test_root_and_health_details():
    assert client.get("/").status_code == 200
    body = client.get("/health").json()
    assert body["status"] == "ok" and "sheets_configured" in body and "voice_transcription" in body
    assert client.head("/health").status_code == 200


def test_voice_transcribe(monkeypatch):
    from app.routes import voice

    monkeypatch.setenv("GEMINI_API_KEY", "x")
    monkeypatch.setattr(voice, "is_available", lambda: True)
    monkeypatch.setattr(voice, "transcribe_audio", lambda data, mime: "start a 25 minute session")
    ok = client.post("/voice/transcribe", content=b"RIFFfake", headers={"content-type": "audio/wav"})
    assert ok.status_code == 200 and ok.json() == {"text": "start a 25 minute session"}
    assert client.post("/voice/transcribe", content=b"", headers={"content-type": "audio/wav"}).status_code == 400
    assert client.post("/voice/transcribe", content=b"x", headers={"content-type": "text/plain"}).status_code == 415
    big = b"0" * (voice.MAX_AUDIO_BYTES + 1)
    assert client.post("/voice/transcribe", content=big, headers={"content-type": "audio/wav"}).status_code == 413


def test_voice_transcribe_unconfigured(monkeypatch):
    from app.routes import voice

    monkeypatch.setattr(voice, "is_available", lambda: False)
    r = client.post("/voice/transcribe", content=b"abc", headers={"content-type": "audio/wav"})
    assert r.status_code == 503 and "GEMINI_API_KEY" in r.json()["detail"]
