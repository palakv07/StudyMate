"""Pydantic models for API request/response bodies."""

from pydantic import BaseModel, Field, field_validator


class SolveRequest(BaseModel):
    problem: str = Field(..., min_length=1, max_length=200, examples=["Coin Change"])
    topic: str = Field(..., min_length=1, max_length=80, examples=["DP"])
    difficulty: str = Field(..., pattern="^(?i:easy|medium|hard)$", examples=["Medium"])
    time_taken: int = Field(..., ge=1, le=1440, description="Minutes spent solving")

    @field_validator("problem", "topic")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("must not be blank")
        return v

    @field_validator("difficulty")
    @classmethod
    def _title(cls, v: str) -> str:
        return v.strip().title()


class SolveResponse(BaseModel):
    ok: bool
    problem: str
    weakness_score: float
    message: str


class RecommendationItem(BaseModel):
    problem: str
    topic: str
    difficulty: str
    weakness_score: float
    status: str


class RecommendResponse(BaseModel):
    recommendations: list[RecommendationItem]
    ai_advice: str
    weak_topics: list[dict]


class StatsResponse(BaseModel):
    solved_count: int
    total_problems: int
    topic_distribution: dict[str, int]
    weak_topics: list[dict]
    average_solve_time: float
    sheet_name: str = ""
    sheet_url: str = ""
