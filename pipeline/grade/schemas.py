from pydantic import BaseModel
from typing import Literal


class Level(BaseModel):
    name: str
    points: int


class Criterion(BaseModel):
    name: str
    levels: list[Level]


class Meta(BaseModel):
    assignment_title: str
    assignment_description: str
    max_score: int
    content_type: Literal["sql", "text", "code"]
    files: list[str]
    criteria: list[Criterion]
    submitted_at: str
    due_date: str


class CriterionScore(BaseModel):
    points: int
    level: str
    comment: str


class Grade(BaseModel):
    score: int | None = 0
    feedback: str = ""
    rubric_breakdown: dict[str, CriterionScore] = {}
