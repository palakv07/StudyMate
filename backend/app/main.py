"""
AI StudyMate — FastAPI backend entry point.
Run with: uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
"""

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

# Load backend/.env before services read environment variables
load_dotenv(Path(__file__).resolve().parents[1] / ".env")

from app.config import env  # noqa: E402
from app.routes import calendar, recommend, solve, stats, voice  # noqa: E402

logger = logging.getLogger("studymate")

VERSION = "1.2.0"


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Seed the sheet + export Coral CSV on startup when credentials exist."""
    try:
        from app.services.coral_sync import export_sheet_to_coral
        from app.services.sheets_service import get_sheets_service

        sheets = get_sheets_service()
        sheets.seed_if_empty()
        export_sheet_to_coral(sheets.get_all_rows())
        logger.info("Sheet ready: %s", sheets.sheet_name)
    except Exception as exc:  # app must still start so /health works
        logger.warning("Startup sheet sync skipped: %s", exc)
    yield


app = FastAPI(
    title="AI StudyMate API",
    description="Track LeetCode progress, sync Sheets/Notion, get AI recommendations.",
    version=VERSION,
    lifespan=lifespan,
)

# CORS_ORIGINS="https://my-frontend.onrender.com,http://localhost:5173" to lock down; default is open.
_origins = [o.strip() for o in env("CORS_ORIGINS", "*").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(solve.router, tags=["solve"])
app.include_router(recommend.router, tags=["recommend"])
app.include_router(stats.router, tags=["stats"])
app.include_router(calendar.router, tags=["calendar"])
app.include_router(voice.router, tags=["voice"])


@app.get("/")
def root():
    """Friendly landing response so opening the bare URL (or a platform ping) isn't a 404."""
    return {"service": "AI StudyMate API", "version": VERSION, "docs": "/docs", "health": "/health"}


@app.api_route("/health", methods=["GET", "HEAD"])
def health():
    """Cheap liveness check. Never touches Google/Notion so it answers as soon as the app boots."""
    from app.ai.transcribe import is_available as transcription_available
    from app.services.sheets_service import get_sheets_service

    sheets_ok = get_sheets_service().is_configured()
    voice_ok = transcription_available()

    hints: list[str] = []
    if not sheets_ok:
        hints.append(
            "Google Sheets is not configured: set GOOGLE_CREDENTIALS_JSON to the full service-account JSON "
            "(one line). A credentials.json file is not available on hosted servers."
        )
    if not voice_ok:
        hints.append("Optional: set GEMINI_API_KEY to enable AI advice and server-side voice transcription.")

    return {
        "status": "ok",
        "service": "AI StudyMate",
        "version": VERSION,
        "sheets_configured": sheets_ok,
        "voice_transcription": voice_ok,
        "hints": hints,
    }
