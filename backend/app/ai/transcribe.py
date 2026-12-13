"""Server-side speech-to-text (fallback for browsers whose Web Speech service is blocked)."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError

from app.ai.gemini_agent import _is_model_not_found, _is_quota_error, candidate_models
from app.config import env

TRANSCRIBE_TIMEOUT_SECONDS = 25
SUPPORTED_MIME_TYPES = {
    "audio/wav", "audio/x-wav", "audio/wave", "audio/mpeg", "audio/mp3",
    "audio/ogg", "audio/flac", "audio/aac", "audio/aiff",
}
PROMPT = (
    "Transcribe this short spoken command to plain text. Reply with ONLY the words that "
    "were spoken, with no quotes or commentary. If there is no clear speech, reply with an empty string."
)


class TranscriptionUnavailable(RuntimeError):
    """Raised when server-side transcription is not configured or failed."""


def is_available() -> bool:
    return bool(env("GEMINI_API_KEY"))


def transcribe_audio(data: bytes, mime_type: str = "audio/wav") -> str:
    api_key = env("GEMINI_API_KEY")
    if not api_key:
        raise TranscriptionUnavailable(
            "Server-side transcription needs GEMINI_API_KEY to be set on the backend."
        )
    # Not `with ThreadPoolExecutor`: its __exit__ would wait for the worker and defeat the timeout.
    pool = ThreadPoolExecutor(max_workers=1)
    try:
        future = pool.submit(_call_gemini, api_key, data, mime_type)
        return future.result(timeout=TRANSCRIBE_TIMEOUT_SECONDS).strip()
    except FuturesTimeoutError as exc:
        raise TranscriptionUnavailable("Transcription timed out. Please try again.") from exc
    except TranscriptionUnavailable:
        raise
    except Exception as exc:
        raise TranscriptionUnavailable(_friendly_error(exc)) from exc
    finally:
        pool.shutdown(wait=False, cancel_futures=True)


def _friendly_error(exc: Exception) -> str:
    if _is_quota_error(exc):
        return "Gemini's free quota is used up for now. Try again later, or type your command."
    if _is_model_not_found(exc):
        return (
            "None of the Gemini models I tried are available to your API key. "
            "Set GEMINI_MODEL on the backend to a current model (see ai.google.dev/gemini-api/docs/models)."
        )
    msg = str(exc).lower()
    if "api key" in msg or "401" in msg or "403" in msg or "permission" in msg:
        return "Gemini rejected the API key. Check GEMINI_API_KEY on the backend."
    return f"Transcription failed: {exc}"


def _call_gemini(api_key: str, data: bytes, mime_type: str) -> str:
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=api_key)
    audio = types.Part.from_bytes(data=data, mime_type=mime_type)
    last_error: Exception | None = None
    for model in candidate_models(client):
        try:
            response = client.models.generate_content(model=model, contents=[PROMPT, audio])
            return (response.text or "").strip().strip('"')
        except Exception as exc:
            last_error = exc
            if _is_quota_error(exc) or _is_model_not_found(exc):
                continue
            raise
    if last_error:
        raise last_error
    return ""
