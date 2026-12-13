"""Google Calendar OAuth + event scheduling.

Deployment notes
- BACKEND_URL (e.g. https://studymate-xxxx.onrender.com) sets the OAuth redirect URI.
  Defaults to http://127.0.0.1:8000 for local development.
- GOOGLE_OAUTH_CLIENT_JSON can hold the OAuth client JSON directly (useful on Render,
  where you can't drop a file into the container).
- CALENDAR_DATA_DIR controls where the token is stored. On Render's free tier the disk
  is ephemeral, so the calendar must be re-connected after each redeploy/restart.
"""

from __future__ import annotations

import json
import os
from datetime import datetime, timedelta
from pathlib import Path
from typing import Dict, List, Optional
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import Flow
from googleapiclient.discovery import build

from app.config import env

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = Path(env("CALENDAR_DATA_DIR") or ROOT)

CLIENT_SECRETS = ROOT / "google_oauth_client.json"
TOKEN_PATH = DATA_DIR / ".calendar_token.json"
PKCE_PATH = DATA_DIR / ".calendar_pkce.json"

BACKEND_URL = (env("BACKEND_URL") or "http://127.0.0.1:8000").rstrip("/")
REDIRECT_URI = f"{BACKEND_URL}/calendar/oauth2callback"

# Google only accepts plain-HTTP redirects for localhost, so only relax oauthlib's
# HTTPS check in that case.
if REDIRECT_URI.startswith("http://"):
    os.environ.setdefault("OAUTHLIB_INSECURE_TRANSPORT", "1")

SCOPES = [
    "https://www.googleapis.com/auth/calendar.events",
    "https://www.googleapis.com/auth/calendar.readonly",
]


def _client_config() -> Optional[dict]:
    raw = env("GOOGLE_OAUTH_CLIENT_JSON")
    return json.loads(raw) if raw else None


def _make_flow() -> Flow:
    config = _client_config()
    if config:
        return Flow.from_client_config(config, scopes=SCOPES, redirect_uri=REDIRECT_URI)
    if not CLIENT_SECRETS.exists():
        raise FileNotFoundError(
            "Google OAuth client not found. Save it as backend/google_oauth_client.json "
            "or set GOOGLE_OAUTH_CLIENT_JSON."
        )
    return Flow.from_client_secrets_file(
        str(CLIENT_SECRETS), scopes=SCOPES, redirect_uri=REDIRECT_URI
    )


def _load_credentials() -> Optional[Credentials]:
    if not TOKEN_PATH.exists():
        return None
    creds = Credentials.from_authorized_user_info(json.loads(TOKEN_PATH.read_text()), SCOPES)
    if creds and creds.expired and creds.refresh_token:
        creds.refresh(Request())
        TOKEN_PATH.write_text(creds.to_json())
    return creds


def get_auth_url() -> str:
    flow = _make_flow()
    auth_url, state = flow.authorization_url(
        access_type="offline",
        include_granted_scopes="true",
        prompt="consent",
    )
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    PKCE_PATH.write_text(json.dumps({"state": state, "code_verifier": flow.code_verifier}))
    return auth_url


def save_credentials_from_authorization_response(authorization_response: str) -> Credentials:
    if not PKCE_PATH.exists():
        raise RuntimeError("Authorization session expired. Click 'Connect Google Calendar' again.")
    pkce = json.loads(PKCE_PATH.read_text())

    # Behind Render's proxy request.url can be http://; Google redirected to https.
    if REDIRECT_URI.startswith("https://") and authorization_response.startswith("http://"):
        authorization_response = "https://" + authorization_response[len("http://"):]

    flow = _make_flow()
    flow.code_verifier = pkce["code_verifier"]
    flow.fetch_token(authorization_response=authorization_response)
    creds = flow.credentials

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    TOKEN_PATH.write_text(creds.to_json())
    try:
        PKCE_PATH.unlink()
    except OSError:
        pass
    return creds


def is_connected() -> bool:
    return TOKEN_PATH.exists()


def disconnect() -> None:
    try:
        TOKEN_PATH.unlink()
    except OSError:
        pass


def _get_service():
    creds = _load_credentials()
    if not creds:
        raise RuntimeError("Calendar not connected")
    return build("calendar", "v3", credentials=creds, cache_discovery=False)


def _resolve_tz(name: str) -> ZoneInfo:
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        return ZoneInfo("UTC")


def create_event(
    summary: str,
    start_dt: datetime,
    end_dt: datetime,
    timezone_name: str = "UTC",
    description: str = "",
) -> Dict:
    event = {
        "summary": summary,
        "description": description,
        "start": {"dateTime": start_dt.isoformat(), "timeZone": timezone_name},
        "end": {"dateTime": end_dt.isoformat(), "timeZone": timezone_name},
    }
    return _get_service().events().insert(calendarId="primary", body=event).execute()


def schedule_recommendations(
    items: List[Dict],
    start_time: Optional[datetime] = None,
    timezone_name: str = "UTC",
) -> List[Dict]:
    """Create back-to-back study events (10 min gap). Starts in 1 hour by default."""
    tz = _resolve_tz(timezone_name)
    if start_time is None:
        start_time = datetime.now(tz) + timedelta(hours=1)
    elif start_time.tzinfo is None:
        start_time = start_time.replace(tzinfo=tz)

    results: List[Dict] = []
    cursor = start_time
    for item in items:
        title = item.get("title") or item.get("summary") or "Study Session"
        try:
            duration = max(5, int(item.get("duration_mins", 60)))
        except (TypeError, ValueError):
            duration = 60
        end_time = cursor + timedelta(minutes=duration)
        results.append(
            create_event(
                f"StudyMate: {title}",
                cursor,
                end_time,
                timezone_name=str(tz),
                description=item.get("description", "Scheduled by AI StudyMate"),
            )
        )
        cursor = end_time + timedelta(minutes=10)
    return results
