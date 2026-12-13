"""Google Calendar routes."""

from datetime import datetime
from typing import Optional

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field

from app.services.calendar_service import (
    disconnect,
    get_auth_url,
    is_connected,
    save_credentials_from_authorization_response,
    schedule_recommendations,
)

router = APIRouter()


class ScheduleItem(BaseModel):
    title: str = Field(..., min_length=1)
    duration_mins: int = Field(60, ge=5, le=480)


class ScheduleRequest(BaseModel):
    items: list[ScheduleItem]
    start_time: Optional[datetime] = None  # ISO 8601; defaults to 1 hour from now
    timezone: str = "UTC"  # IANA name, e.g. "Asia/Kolkata"


@router.get("/calendar/status")
def calendar_status():
    return {"connected": is_connected()}


@router.get("/calendar/auth_url")
def calendar_auth_url():
    try:
        return {"url": get_auth_url()}
    except FileNotFoundError as e:
        raise HTTPException(status_code=503, detail=str(e)) from e
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e)) from e


@router.get("/calendar/oauth2callback", response_class=HTMLResponse)
def oauth2callback(request: Request):
    try:
        save_credentials_from_authorization_response(str(request.url))
        return HTMLResponse(
            "<html><body style='font-family:sans-serif;text-align:center;padding:3rem'>"
            "<h3>Calendar connected ✅</h3><p>You can close this tab and return to StudyMate.</p>"
            "</body></html>"
        )
    except Exception as e:
        return HTMLResponse(
            f"<html><body style='font-family:sans-serif;padding:3rem'><h3>Could not connect</h3>"
            f"<p>{e}</p></body></html>",
            status_code=400,
        )


@router.post("/calendar/disconnect")
def calendar_disconnect():
    disconnect()
    return {"connected": False}


@router.post("/calendar/schedule")
def calendar_schedule(body: ScheduleRequest):
    if not body.items:
        raise HTTPException(status_code=400, detail="No items to schedule")
    if not is_connected():
        raise HTTPException(status_code=409, detail="Google Calendar is not connected")
    try:
        results = schedule_recommendations(
            [i.model_dump() for i in body.items],
            start_time=body.start_time,
            timezone_name=body.timezone,
        )
        return {
            "scheduled": [r.get("id") for r in results],
            "links": [r.get("htmlLink") for r in results],
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e)) from e
