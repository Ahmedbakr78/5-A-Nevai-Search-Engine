"""Advanced search API - full-text search across tasks, projects, and labels."""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.collection import Collection
from app.models.label import Label
from app.models.project import Project
from app.models.task import Task
from app.models.user import User
from app.utils.dependencies import get_current_active_user

router = APIRouter(prefix="/search", tags=["search"])


class SearchResult(BaseModel):
    type: str
    id: str
    title: str
    subtitle: str
    metadata: dict


class SearchResponse(BaseModel):
    query: str
    total: int
    tasks: list[SearchResult]
    projects: list[SearchResult]
    labels: list[SearchResult]
    collections: list[SearchResult]


@router.get("", response_model=SearchResponse)
def advanced_search(
    q: str = Query(..., min_length=1, description="Search query"),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> SearchResponse:
    """Search across tasks, projects, labels, and collections."""
    search_pattern = f"%{q}%"

    # Search tasks
    tasks = (
        db.query(Task)
        .filter(
            or_(
                Task.title.ilike(search_pattern),
                Task.description.ilike(search_pattern),
            ),
            or_(
                Task.created_by == current_user.id,
                Task.assigned_to == current_user.id,
            ),
        )
        .limit(limit)
        .all()
    )

    # Search projects
    projects = (
        db.query(Project)
        .filter(
            or_(
                Project.name.ilike(search_pattern),
                Project.description.ilike(search_pattern),
            ),
            Project.created_by == current_user.id,
        )
        .limit(limit)
        .all()
    )

    # Search labels
    labels = (
        db.query(Label)
        .filter(
            Label.name.ilike(search_pattern),
            Label.user_id == current_user.id,
        )
        .limit(limit)
        .all()
    )

    # Search collections
    collections = (
        db.query(Collection)
        .filter(
            Collection.name.ilike(search_pattern),
            Collection.user_id == current_user.id,
        )
        .limit(limit)
        .all()
    )

    task_results = [
        SearchResult(
            type="task",
            id=str(t.id),
            title=t.title,
            subtitle=f"Status: {t.status.value if hasattr(t.status, 'value') else t.status} | Priority: {t.priority.value if hasattr(t.priority, 'value') else t.priority}",
            metadata={
                "project_id": str(t.project_id),
                "status": t.status.value if hasattr(t.status, 'value') else str(t.status),
                "due_date": str(t.due_date) if t.due_date else None,
            },
        )
        for t in tasks
    ]

    project_results = [
        SearchResult(
            type="project",
            id=str(p.id),
            title=p.name,
            subtitle=p.description or "No description",
            metadata={"color": p.color, "icon": p.icon},
        )
        for p in projects
    ]

    label_results = [
        SearchResult(
            type="label",
            id=str(l.id),
            title=l.name,
            subtitle=f"Color: {l.color}",
            metadata={"color": l.color, "icon": l.icon, "usage_count": l.usage_count},
        )
        for l in labels
    ]

    collection_results = [
        SearchResult(
            type="collection",
            id=str(c.id),
            title=c.name,
            subtitle=c.description or "No description",
            metadata={"default_view": c.default_view.value if hasattr(c.default_view, 'value') else str(c.default_view)},
        )
        for c in collections
    ]

    total = len(task_results) + len(project_results) + len(label_results) + len(collection_results)

    return SearchResponse(
        query=q,
        total=total,
        tasks=task_results,
        projects=project_results,
        labels=label_results,
        collections=collection_results,
    )
