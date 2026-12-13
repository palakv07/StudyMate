"""Voice routes: server-side transcription fallback."""

from fastapi import APIRouter, HTTPException, Request
from fastapi.concurrency import run_in_threadpool

from app.ai.transcribe import (
    SUPPORTED_MIME_TYPES,
    TranscriptionUnavailable,
    is_available,
    transcribe_audio,
)

router = APIRouter()

MAX_AUDIO_BYTES = 5 * 1024 * 1024  # ~2.5 min of 16 kHz mono WAV; commands are a few seconds


@router.post("/voice/transcribe")
async def voice_transcribe(request: Request):
    """Body = raw audio bytes (Content-Type: audio/wav). Returns {"text": "..."}."""
    if not is_available():
        raise HTTPException(
            status_code=503,
            detail="Server-side voice transcription is not configured (set GEMINI_API_KEY on the backend).",
        )
    mime = request.headers.get("content-type", "audio/wav").split(";")[0].strip().lower()
    if mime not in SUPPORTED_MIME_TYPES:
        raise HTTPException(status_code=415, detail=f"Unsupported audio type: {mime}")

    data = await request.body()
    if not data:
        raise HTTPException(status_code=400, detail="Empty audio body")
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="Audio too long. Keep voice commands short.")

    try:
        text = await run_in_threadpool(transcribe_audio, data, mime)
    except TranscriptionUnavailable as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return {"text": text}
