"""Offline tests: no Google/Notion/Gemini credentials needed."""

from app.ai.gemini_agent import generate_study_advice
from app.models.schemas import SolveRequest
from app.services.recommendation_service import compute_stats, get_recommendations
from app.services.sheets_service import (
    COLUMNS,
    SheetsService,
    build_column_map,
    column_letter,
    parse_values,
)
from app.services.status_utils import is_solved
from app.services.weakness_service import calculate_weakness_score, topic_weakness_averages
import pytest


def test_column_letter():
    assert [column_letter(i) for i in (0, 6, 25, 26, 27)] == ["A", "G", "Z", "AA", "AB"]


def test_is_solved_variants():
    assert is_solved({"status": "Accepted"})
    assert is_solved({"status": "", "date_solved": "2026-01-01"})
    assert not is_solved({"status": "Wrong Answer"})
    assert not is_solved({"status": "Unsolved", "date_solved": "2026-01-01"})
    assert not is_solved({})


def test_weakness_score_bounds():
    assert calculate_weakness_score(30, "Easy") == 35.0
    assert calculate_weakness_score(10_000, "Hard") == 90.0
    assert calculate_weakness_score(1, "weird") > 0


def test_parse_values_keeps_true_sheet_row_numbers_across_blank_rows():
    values = [
        ["Problem Name", "Category", "Level", "State", "Mins", "Weakness", "Date"],
        ["Two Sum", "Arrays", "Easy", "Solved", "10", "20", "2026-01-01"],
        ["", "", "", "", "", "", ""],  # blank row in the middle
        ["Coin Change", "DP", "Medium", "Unsolved", "0", "45", ""],
    ]
    parsed = parse_values(values)
    assert [(r, row["problem"]) for r, row in parsed] == [(2, "Two Sum"), (4, "Coin Change")]
    assert parsed[0][1]["status"] == "Solved"


def test_header_aliases_and_reordered_columns():
    cm = build_column_map(["Status", "Title", "Pattern"])
    assert cm["status"] == 0 and cm["problem"] == 1 and cm["topic"] == 2
    # unmapped columns fall back to their default position without colliding silently
    assert set(cm) == set(COLUMNS)


class FakeWorksheet:
    def __init__(self, values):
        self.values = [list(r) for r in values]
        self.calls = []

    def get_all_values(self):
        return [list(r) for r in self.values]

    def row_values(self, i):
        return list(self.values[i - 1]) if len(self.values) >= i else []

    def update(self, **kw):
        self.calls.append(("update", kw))

    def append_row(self, row, **kw):
        self.values.append(list(row))
        self.calls.append(("append_row", row))

    def append_rows(self, rows, **kw):
        self.values.extend(list(r) for r in rows)

    def batch_update(self, data, **kw):
        self.calls.append(("batch_update", data))
        for item in data:
            cell = item["range"]
            col = 0
            letters = "".join(c for c in cell if c.isalpha())
            for ch in letters:
                col = col * 26 + (ord(ch) - 64)
            col -= 1
            row = int("".join(c for c in cell if c.isdigit())) - 1
            while len(self.values[row]) <= col:
                self.values[row].append("")
            self.values[row][col] = item["values"][0][0]


def make_service(values):
    svc = SheetsService()
    svc._worksheet = FakeWorksheet(values)
    svc._header_checked = True
    svc._seed_checked = True
    return svc


HEADER = ["problem", "topic", "difficulty", "status", "time_taken", "weakness_score", "date_solved"]


def test_update_weakness_hits_correct_rows_despite_blank_rows_and_batches_once():
    svc = make_service(
        [
            HEADER,
            ["Two Sum", "Arrays", "Easy", "Solved", 10, 20, "2026-01-01"],
            ["", "", "", "", "", "", ""],
            ["Coin Change", "DP", "Medium", "Unsolved", 0, 45, ""],
            ["Word Break", "DP", "Medium", "Unsolved", 0, 48, ""],
            ["Number of Islands", "Graph", "Medium", "Unsolved", 0, 38, ""],
        ]
    )
    svc.update_weakness_for_topic("dp", 5.0)
    ws = svc._worksheet
    batch_calls = [c for c in ws.calls if c[0] == "batch_update"]
    assert len(batch_calls) == 1  # one API call, not one per cell
    assert ws.values[3][5] == 50.0  # Coin Change (sheet row 4)
    assert ws.values[4][5] == 53.0  # Word Break (sheet row 5)
    assert ws.values[5][5] == 38  # Graph untouched
    assert ws.values[1][5] == 20  # solved row untouched


def test_append_solved_updates_existing_row_in_place():
    svc = make_service([HEADER, ["Coin Change", "DP", "Medium", "Unsolved", 0, 45, ""]])
    svc.append_solved("coin change", "DP", "Medium", 40, 60.0)
    row = svc._worksheet.values[1]
    assert row[3] == "Solved" and row[4] == 40 and row[5] == 60.0
    assert len(svc._worksheet.values) == 2  # no duplicate row


def test_append_solved_respects_custom_column_order():
    svc = make_service([["Status", "Title", "Pattern", "Level", "Mins", "Weakness", "Date"]])
    svc.append_solved("Two Sum", "Arrays", "Easy", 12, 20.0)
    row = svc._worksheet.values[1]
    assert row[0] == "Solved" and row[1] == "Two Sum" and row[2] == "Arrays"


def test_recommendations_and_stats():
    rows = [
        {"problem": "A", "topic": "DP", "difficulty": "Easy", "status": "Solved", "time_taken": 40,
         "weakness_score": 70, "date_solved": "2026-01-01"},
        {"problem": "B", "topic": "DP", "difficulty": "Medium", "status": "Unsolved", "time_taken": 0,
         "weakness_score": 20, "date_solved": ""},
        {"problem": "C", "topic": "Graph", "difficulty": "Medium", "status": "Unsolved", "time_taken": 0,
         "weakness_score": 30, "date_solved": ""},
    ]
    recs, weak = get_recommendations(rows, limit=5)
    assert [r["problem"] for r in recs] == ["B", "C"]  # weak-topic boost puts DP first
    assert weak[0]["topic"] == "DP"
    stats = compute_stats(rows)
    assert stats["solved_count"] == 1 and stats["total_problems"] == 3
    assert topic_weakness_averages(rows) == {"DP": 70.0}


def test_advice_falls_back_without_api_key(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    text = generate_study_advice([{"topic": "DP", "avg_weakness": 60}], [{"problem": "Coin Change"}], {})
    assert "DP" in text and "Coin Change" in text


def test_solve_request_validation():
    ok = SolveRequest(problem="  Coin Change ", topic="DP", difficulty="medium", time_taken=20)
    assert ok.problem == "Coin Change" and ok.difficulty == "Medium"
    with pytest.raises(Exception):
        SolveRequest(problem="x", topic="DP", difficulty="impossible", time_taken=20)
    with pytest.raises(Exception):
        SolveRequest(problem="   ", topic="DP", difficulty="Easy", time_taken=20)


# ---- Gemini model selection (models get retired every few months) -------------------------
class _FakeModel:
    def __init__(self, name, actions=("generateContent",)):
        self.name, self.supported_actions = name, list(actions)


class _FakeModels:
    def __init__(self, names, behaviours=None):
        self._names, self.behaviours, self.calls = names, behaviours or {}, []

    def list(self):
        return [m if isinstance(m, _FakeModel) else _FakeModel(m) for m in self._names]

    def generate_content(self, model, contents):
        self.calls.append(model)
        outcome = self.behaviours.get(model, "ok")
        if outcome != "ok":
            raise RuntimeError(outcome)

        class R:
            text = f"answer from {model}"

        return R()


class _FakeClient:
    def __init__(self, names, behaviours=None):
        self.models = _FakeModels(names, behaviours)


def _fresh_cache():
    from app.ai import gemini_agent

    gemini_agent._discovered.update(at=0.0, names=[])
    return gemini_agent


def test_candidate_models_discovers_newest_stable_flash_first(monkeypatch):
    ga = _fresh_cache()
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    client = _FakeClient([
        "models/gemini-2.0-flash", "models/gemini-3.5-flash-lite", "models/gemini-3.7-flash",
        "models/gemini-3.7-flash-preview", "models/gemini-3.6-flash-image", "models/gemini-3.6-flash",
        "models/gemini-3.7-pro", _FakeModel("models/gemini-3.9-flash", actions=["embedContent"]),
    ])
    models = ga.candidate_models(client)
    assert models[:3] == ["gemini-3.7-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"]
    assert "gemini-3.9-flash" not in models and "gemini-3.7-flash-preview" not in models


def test_candidate_models_env_override_first_and_static_fallback(monkeypatch):
    ga = _fresh_cache()
    monkeypatch.setenv("GEMINI_MODEL", "my-pinned-model")
    broken = _FakeClient([])
    broken.models.list = lambda: (_ for _ in ()).throw(RuntimeError("list failed"))
    models = ga.candidate_models(broken)
    assert models[0] == "my-pinned-model" and "gemini-3.5-flash" in models  # discovery failure is tolerated


def test_call_gemini_skips_retired_and_quota_models(monkeypatch):
    ga = _fresh_cache()
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    client = _FakeClient(
        ["gemini-3.7-flash", "gemini-3.6-flash", "gemini-3.5-flash"],
        {
            "gemini-3.7-flash": "404 NOT_FOUND. This model is no longer available",
            "gemini-3.6-flash": "429 RESOURCE_EXHAUSTED quota",
        },
    )
    import google.genai as genai

    monkeypatch.setattr(genai, "Client", lambda api_key: client)
    out = ga._call_gemini("k", [{"topic": "DP", "avg_weakness": 50}], [{"problem": "Coin Change"}], {})
    assert out == "answer from gemini-3.5-flash"
    assert client.models.calls == ["gemini-3.7-flash", "gemini-3.6-flash", "gemini-3.5-flash"]


def test_transcribe_friendly_errors():
    from app.ai.transcribe import _friendly_error

    assert "GEMINI_MODEL" in _friendly_error(RuntimeError("404 NOT_FOUND no longer available"))
    assert "quota" in _friendly_error(RuntimeError("429 RESOURCE_EXHAUSTED")).lower()
    assert "GEMINI_API_KEY" in _friendly_error(RuntimeError("403 API key not valid"))
