"""Gemini-powered study advice using the google-genai SDK."""

from __future__ import annotations

import re
import time
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError

from app.config import env

# Google retires Gemini models every few months (gemini-2.0-* was shut down in June 2026), so
# hardcoded names go stale. Resolution order, see candidate_models():
#   1. GEMINI_MODEL env var (set this to pin a model)
#   2. models your API key can actually use, discovered via the API (newest first)
#   3. the static list below, only as a last resort
# Current list: https://ai.google.dev/gemini-api/docs/models
FALLBACK_MODELS = ["gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]
GEMINI_MODELS = FALLBACK_MODELS  # kept for backwards compatibility
GEMINI_TIMEOUT_SECONDS = 12
MAX_MODELS_TO_TRY = 4
_DISCOVERY_TTL_SECONDS = 6 * 3600
_discovered: dict = {"at": 0.0, "names": []}
_STABLE_FLASH = re.compile(r"^gemini-(\d+(?:\.\d+)?)-flash(-lite)?$")  # skips -preview/-image/-tts/-live/-001


def _discover_models(client) -> list[str]:
    """Stable Gemini flash models this API key can call, newest first (cached for a few hours)."""
    now = time.time()
    if _discovered["names"] and now - _discovered["at"] < _DISCOVERY_TTL_SECONDS:
        return list(_discovered["names"])
    found: list[tuple[float, int, str]] = []
    try:
        for model in client.models.list():
            name = str(getattr(model, "name", "") or "").removeprefix("models/")
            match = _STABLE_FLASH.match(name)
            if not match:
                continue
            actions = getattr(model, "supported_actions", None)
            if actions is not None and "generateContent" not in actions:
                continue
            # newest version first; plain flash before flash-lite
            found.append((-float(match.group(1)), 1 if match.group(2) else 0, name))
    except Exception:
        return []  # discovery is best-effort; fall back to the static list
    names = [n for _, _, n in sorted(found)]
    if names:
        _discovered.update(at=now, names=names)
    return names


def candidate_models(client) -> list[str]:
    """Models to try, in order, without duplicates."""
    ordered: list[str] = []
    pinned = env("GEMINI_MODEL")
    for name in ([pinned] if pinned else []) + _discover_models(client) + FALLBACK_MODELS:
        if name and name not in ordered:
            ordered.append(name)
    return ordered[: MAX_MODELS_TO_TRY + (1 if pinned else 0)]


def generate_study_advice(
    weak_topics: list[dict],
    recommendations: list[dict],
    stats: dict,
) -> str:
    api_key = env("GEMINI_API_KEY")
    if not api_key:
        return _fallback_advice(weak_topics, recommendations)

    # Don't use `with ThreadPoolExecutor`: its __exit__ waits for the worker, which
    # would defeat the timeout. shutdown(wait=False) lets us return immediately.
    pool = ThreadPoolExecutor(max_workers=1)
    try:
        future = pool.submit(_call_gemini, api_key, weak_topics, recommendations, stats)
        text = future.result(timeout=GEMINI_TIMEOUT_SECONDS)
        return text if text else _fallback_advice(weak_topics, recommendations)
    except FuturesTimeoutError:
        return _fallback_advice(weak_topics, recommendations)
    except Exception as exc:
        return _fallback_advice(weak_topics, recommendations) + f" ({_friendly_gemini_error(exc)})"
    finally:
        pool.shutdown(wait=False, cancel_futures=True)


def _call_gemini(
    api_key: str,
    weak_topics: list[dict],
    recommendations: list[dict],
    stats: dict,
) -> str:
    from google import genai

    client = genai.Client(api_key=api_key)
    prompt = _build_prompt(weak_topics, recommendations, stats)
    last_error: Exception | None = None

    for model in candidate_models(client):
        try:
            response = client.models.generate_content(model=model, contents=prompt)
            text = (response.text or "").strip()
            if text:
                return text
        except Exception as exc:
            last_error = exc
            if _is_quota_error(exc):
                continue
            if _is_model_not_found(exc):
                continue
            raise

    if last_error:
        raise last_error
    return ""


def _is_quota_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return "429" in msg or "quota" in msg or "resource_exhausted" in msg


def _is_model_not_found(exc: Exception) -> bool:
    msg = str(exc).lower()
    return "404" in msg or "not found" in msg or "no longer available" in msg


def _friendly_gemini_error(exc: Exception) -> str:
    msg = str(exc).lower()
    if "429" in msg or "quota" in msg:
        return "Gemini free quota reached today — using rule-based advice"
    if "api key" in msg or "401" in msg or "403" in msg:
        return "Check GEMINI_API_KEY in backend/.env"
    if "404" in msg or "not found" in msg:
        return "Gemini model unavailable — using rule-based advice"
    return "AI offline — using rule-based advice"


def _build_prompt(
    weak_topics: list[dict],
    recommendations: list[dict],
    stats: dict,
) -> str:
    weak = ", ".join(f"{w['topic']} ({w['avg_weakness']})" for w in weak_topics[:5]) or "none yet"
    recs = ", ".join(r["problem"] for r in recommendations[:5]) or "none"
    return f"""You are a friendly LeetCode coding coach for a beginner.
Given this progress data, write 2-3 short sentences of study advice.
Be specific about topics and next problems. Do not use markdown.

Weak topics (higher avg weakness = more struggle): {weak}
Suggested next problems: {recs}
Solved count: {stats.get('solved_count', 0)}
Total problems: {stats.get('total_problems', 0)}
Average solve time (minutes): {stats.get('average_solve_time', 0)}
"""


def _fallback_advice(weak_topics: list[dict], recommendations: list[dict]) -> str:
    if weak_topics:
        top = weak_topics[0]["topic"]
        msg = f"You are struggling most in {top}. Focus on medium-level {top} questions next."
    else:
        msg = "Great start! Keep solving easy problems to build consistency."
    if recommendations:
        names = ", ".join(r["problem"] for r in recommendations[:3])
        msg += f" Try these next: {names}."
    return msg
