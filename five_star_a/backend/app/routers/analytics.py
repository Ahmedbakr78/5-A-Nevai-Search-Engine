"""User analytics and productivity API."""

from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.services import analytics_service
from app.utils.dependencies import get_current_active_user

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/weekly", response_model=dict)
def weekly_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> dict:
    """Get weekly productivity summary."""
    return analytics_service.get_weekly_summary(db, current_user.id)


@router.get("/streaks", response_model=dict)
def streak_info(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> dict:
    """Get current and longest streaks."""
    return analytics_service.get_streak_info(db, current_user.id)


@router.get("/productivity-score", response_model=dict)
def productivity_score(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> dict:
    """Get today's productivity score."""
    score = analytics_service.calculate_productivity_score(db, current_user.id)
    return {"score": score, "date": date.today().isoformat()}


@router.get("/monthly-trend", response_model=list[dict])
def monthly_trend(
    year: int | None = Query(None),
    month: int | None = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> list[dict]:
    """Get monthly analytics trend."""
    return analytics_service.get_monthly_trend(db, current_user.id, year, month)


@router.get("/goals-completion", response_model=dict)
def goal_completion_rate(
    days: int = Query(30, ge=1, le=365),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> dict:
    """Get goal completion rate."""
    return analytics_service.get_goal_completion_rate(db, current_user.id, days)
