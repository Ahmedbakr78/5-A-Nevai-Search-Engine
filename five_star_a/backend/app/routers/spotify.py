"""Spotify integration API."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.services import spotify_service
from app.utils.dependencies import get_current_active_user

router = APIRouter(prefix="/integrations/spotify", tags=["spotify"])


@router.get("/now-playing", response_model=dict)
async def get_now_playing(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> dict:
    """Get currently playing track."""
    return await spotify_service.get_currently_playing(db, current_user.id)


@router.get("/recent", response_model=list[dict])
async def get_recent_tracks(
    limit: int = Query(20, ge=1, le=50),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> list[dict]:
    """Get recently played tracks."""
    return await spotify_service.get_recent_tracks(db, current_user.id, limit)
