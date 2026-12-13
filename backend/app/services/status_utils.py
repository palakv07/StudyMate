"""Shared status helpers for Google Sheet rows."""

SOLVED_STATUSES = {
    "solved",
    "done",
    "complete",
    "completed",
    "yes",
    "accepted",
    "ac",
}


def is_solved(row: dict) -> bool:
    """A row counts as solved if its status says so, or if status is blank but a solve date exists."""
    status = str(row.get("status", "")).strip().lower()
    if status in SOLVED_STATUSES:
        return True
    if not status and str(row.get("date_solved", "")).strip():
        return True
    return False
