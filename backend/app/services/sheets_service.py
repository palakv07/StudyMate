"""Google Sheets as the primary structured database."""

from __future__ import annotations

import json
import threading
import time
from datetime import date
from pathlib import Path
from typing import Any

import gspread

from app.config import env
from app.services.status_utils import is_solved

# Column order must match scripts/setup_google_sheet.py
COLUMNS = [
    "problem",
    "topic",
    "difficulty",
    "status",
    "time_taken",
    "weakness_score",
    "date_solved",
]

# Accept common header names when the sheet was edited manually
HEADER_ALIASES: dict[str, list[str]] = {
    "problem": ["problem", "problem name", "question", "title", "name", "leetcode"],
    "topic": ["topic", "category", "pattern", "tag"],
    "difficulty": ["difficulty", "level", "diff"],
    "status": ["status", "state", "progress", "acceptance"],
    "time_taken": ["time_taken", "time taken", "time", "minutes", "mins"],
    "weakness_score": ["weakness_score", "weakness score", "weakness", "priority"],
    "date_solved": ["date_solved", "date solved", "date", "solved date"],
}

CACHE_TTL_SECONDS = 20

# Starter problems for recommendations (unsolved until user marks them)
SEED_PROBLEMS = [
    ("Two Sum", "Arrays", "Easy", "Unsolved", 0, 25, ""),
    ("Valid Parentheses", "Stack", "Easy", "Unsolved", 0, 20, ""),
    ("Merge Intervals", "Intervals", "Medium", "Unsolved", 0, 35, ""),
    ("Coin Change", "DP", "Medium", "Unsolved", 0, 45, ""),
    ("Longest Increasing Subsequence", "DP", "Medium", "Unsolved", 0, 50, ""),
    ("Word Break", "DP", "Medium", "Unsolved", 0, 48, ""),
    ("Course Schedule", "Graph", "Medium", "Unsolved", 0, 40, ""),
    ("Number of Islands", "Graph", "Medium", "Unsolved", 0, 38, ""),
    ("Binary Tree Level Order", "Trees", "Medium", "Unsolved", 0, 32, ""),
    ("Trapping Rain Water", "Two Pointers", "Hard", "Unsolved", 0, 55, ""),
]


def column_letter(index: int) -> str:
    """0-based column index -> A1 letter (0 -> A, 26 -> AA)."""
    letters = ""
    index += 1
    while index:
        index, rem = divmod(index - 1, 26)
        letters = chr(65 + rem) + letters
    return letters


def build_column_map(header_row: list[str]) -> dict[str, int]:
    """Map standard column names to sheet column indices (0-based)."""
    col_map: dict[str, int] = {}
    for i, raw in enumerate(header_row):
        h = str(raw).strip().lower()
        if not h:
            continue
        for key, aliases in HEADER_ALIASES.items():
            if h in aliases and key not in col_map:
                col_map[key] = i
    for idx, key in enumerate(COLUMNS):
        col_map.setdefault(key, idx)
    return col_map


def parse_values(values: list[list[Any]]) -> list[tuple[int, dict[str, Any]]]:
    """Turn raw sheet values into (1-based sheet row number, row dict) pairs.

    Blank rows are skipped but row numbers stay correct, so callers can safely
    write back to the exact row they read.
    """
    if len(values) < 2:
        return []
    col_map = build_column_map([str(c) for c in values[0]])
    out: list[tuple[int, dict[str, Any]]] = []
    for sheet_row, raw in enumerate(values[1:], start=2):
        if not any(str(c).strip() for c in raw):
            continue
        row = {
            key: (raw[col_map[key]] if col_map[key] < len(raw) else "")
            for key in COLUMNS
        }
        if not str(row["problem"]).strip():
            continue
        out.append((sheet_row, row))
    return out


class SheetsService:
    def __init__(self) -> None:
        self.sheet_name = env("GOOGLE_SHEET_NAME", "AI StudyMate LeetCode Progress")
        backend_dir = Path(__file__).resolve().parents[2]
        cred_path = env("GOOGLE_CREDENTIALS_PATH", "credentials.json")
        self.creds_file = Path(cred_path)
        if not self.creds_file.is_absolute():
            self.creds_file = backend_dir / cred_path
        self._client: gspread.Client | None = None
        self._worksheet: gspread.Worksheet | None = None
        self._cache_rows: list[dict[str, Any]] | None = None
        self._cache_time: float = 0.0
        self._header_checked = False
        self._seed_checked = False
        self._lock = threading.RLock()
        self._url = ""

    def is_configured(self) -> bool:
        """True if Google credentials are available (does not contact Google)."""
        return bool(env("GOOGLE_CREDENTIALS_JSON")) or self.creds_file.exists()

    # ------------------------------------------------------------------ auth
    def _credentials_info(self) -> dict[str, Any]:
        creds_json = env("GOOGLE_CREDENTIALS_JSON")
        if creds_json:
            return json.loads(creds_json)
        if not self.creds_file.exists():
            raise FileNotFoundError(
                f"Google credentials not found at {self.creds_file}. "
                "Add backend/credentials.json or set GOOGLE_CREDENTIALS_JSON."
            )
        return json.loads(self.creds_file.read_text(encoding="utf-8"))

    def _ensure_client(self) -> gspread.Client:
        if self._client:
            return self._client
        self._client = gspread.service_account_from_dict(self._credentials_info())
        return self._client

    def _service_account_email(self) -> str:
        try:
            return str(self._credentials_info().get("client_email", "service-account"))
        except Exception:
            return "your service account"

    def _open_spreadsheet(self, client: gspread.Client):
        sheet_id = env("GOOGLE_SHEET_ID").replace("-", "")
        errors: list[str] = []

        if sheet_id:
            try:
                return client.open_by_key(sheet_id)
            except gspread.SpreadsheetNotFound:
                errors.append(f"ID {sheet_id} not found or not shared with service account")

        try:
            return client.open(self.sheet_name)
        except gspread.SpreadsheetNotFound:
            errors.append(f"name '{self.sheet_name}' not found or not shared")

        raise FileNotFoundError(
            f"Cannot open Google Sheet. Share the spreadsheet with "
            f"{self._service_account_email()} as Editor. Tried: {'; '.join(errors)}"
        )

    def get_spreadsheet_url(self) -> str:
        if not self._url:
            self._url = self._open_spreadsheet(self._ensure_client()).url
        return self._url

    def _get_worksheet(self) -> gspread.Worksheet:
        if self._worksheet:
            return self._worksheet
        spreadsheet = self._open_spreadsheet(self._ensure_client())
        self._worksheet = spreadsheet.sheet1
        return self._worksheet

    # ---------------------------------------------------------------- helpers
    def ensure_header(self) -> None:
        """Write the standard header if row 1 is empty or clearly not a header."""
        if self._header_checked:
            return
        ws = self._get_worksheet()
        first_row = ws.row_values(1)
        first_cell = first_row[0].strip().lower() if first_row else ""
        if not first_row or first_cell not in HEADER_ALIASES["problem"]:
            ws.update(values=[COLUMNS], range_name="A1:G1", value_input_option="USER_ENTERED")
        self._header_checked = True

    def _invalidate_cache(self) -> None:
        self._cache_rows = None
        self._cache_time = 0.0

    def _read(self) -> tuple[dict[str, int], list[tuple[int, dict[str, Any]]]]:
        ws = self._get_worksheet()
        values = ws.get_all_values()
        header = [str(c) for c in values[0]] if values else []
        return build_column_map(header), parse_values(values)

    def _row_to_cells(self, col_map: dict[str, int], data: dict[str, Any]) -> list[Any]:
        width = max(col_map.values()) + 1
        cells: list[Any] = [""] * width
        for key, value in data.items():
            cells[col_map[key]] = value
        return cells

    # ------------------------------------------------------------------ public
    def seed_if_empty(self) -> None:
        with self._lock:
            if self._seed_checked:
                return
            self.ensure_header()
            ws = self._get_worksheet()
            if len(ws.get_all_values()) <= 1:
                ws.append_rows([list(p) for p in SEED_PROBLEMS], value_input_option="USER_ENTERED")
                self._invalidate_cache()
            self._seed_checked = True

    def get_all_rows(self) -> list[dict[str, Any]]:
        with self._lock:
            self.ensure_header()
            now = time.time()
            if self._cache_rows is not None and now - self._cache_time < CACHE_TTL_SECONDS:
                return list(self._cache_rows)
            _, entries = self._read()
            self._cache_rows = [row for _, row in entries]
            self._cache_time = now
            return list(self._cache_rows)

    def find_row_index(self, problem: str) -> int | None:
        """1-based sheet row index (including header). None if not found."""
        target = problem.strip().lower()
        _, entries = self._read()
        for sheet_row, row in entries:
            if str(row["problem"]).strip().lower() == target:
                return sheet_row
        return None

    def append_solved(
        self,
        problem: str,
        topic: str,
        difficulty: str,
        time_taken: int,
        weakness_score: float,
    ) -> None:
        with self._lock:
            self.ensure_header()
            ws = self._get_worksheet()
            col_map, entries = self._read()
            target = problem.strip().lower()
            row_idx = next(
                (r for r, row in entries if str(row["problem"]).strip().lower() == target),
                None,
            )
            data = {
                "problem": problem.strip(),
                "topic": topic,
                "difficulty": difficulty,
                "status": "Solved",
                "time_taken": time_taken,
                "weakness_score": weakness_score,
                "date_solved": date.today().isoformat(),
            }
            if row_idx:
                ws.batch_update(
                    [
                        {"range": f"{column_letter(col_map[k])}{row_idx}", "values": [[v]]}
                        for k, v in data.items()
                    ],
                    value_input_option="USER_ENTERED",
                )
            else:
                ws.append_row(self._row_to_cells(col_map, data), value_input_option="USER_ENTERED")
            self._invalidate_cache()

    def update_weakness_for_topic(self, topic: str, delta: float) -> None:
        """Bump weakness on unsolved problems in a weak topic (single batched write)."""
        with self._lock:
            ws = self._get_worksheet()
            col_map, entries = self._read()
            letter = column_letter(col_map["weakness_score"])
            updates = []
            for sheet_row, row in entries:
                if str(row["topic"]).strip().lower() != topic.strip().lower() or is_solved(row):
                    continue
                try:
                    current = float(row.get("weakness_score") or 0)
                except (TypeError, ValueError):
                    current = 0.0
                new_score = min(100.0, round(current + delta, 2))
                updates.append({"range": f"{letter}{sheet_row}", "values": [[new_score]]})
            if updates:
                ws.batch_update(updates, value_input_option="USER_ENTERED")
            self._invalidate_cache()


_sheets: SheetsService | None = None


def get_sheets_service() -> SheetsService:
    global _sheets
    if _sheets is None:
        _sheets = SheetsService()
    return _sheets
