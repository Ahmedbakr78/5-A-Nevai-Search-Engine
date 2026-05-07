"""Bulk operations for tasks."""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.task import Task, TaskStatus
from app.models.user import User
from app.schemas.common import MessageResponse
from app.schemas.task import TaskPriority, TaskResponse
from app.utils.dependencies import get_current_active_user

router = APIRouter(prefix="/tasks", tags=["task-bulk"])


class BulkCreateItem(BaseModel):
    title: str = Field(min_length=1, max_length=500)
    description: str | None = None
    project_id: UUID
    priority: TaskPriority = TaskPriority.MEDIUM
    due_date: str | None = None


class BulkStatusUpdate(BaseModel):
    task_ids: list[UUID]
    status: TaskStatus


class BulkPriorityUpdate(BaseModel):
    task_ids: list[UUID]
    priority: TaskPriority


class BulkDeleteRequest(BaseModel):
    task_ids: list[UUID]


class BulkResponse(BaseModel):
    success_count: int
    failed_count: int
    results: list[dict]
    errors: list[str]


@router.post("/bulk/create", response_model=BulkResponse, status_code=status.HTTP_201_CREATED)
def bulk_create_tasks(
    payload: list[BulkCreateItem],
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> BulkResponse:
    """Create multiple tasks at once."""
    results = []
    errors = []

    for item in payload:
        try:
            task = Task(
                title=item.title,
                description=item.description,
                project_id=item.project_id,
                priority=item.priority.value,
                created_by=current_user.id,
                status=TaskStatus.todo,
            )
            db.add(task)
            db.flush()
            results.append({"title": item.title, "id": str(task.id)})
        except Exception as e:
            errors.append(f"Failed to create '{item.title}': {str(e)}")

    db.commit()
    # IDs are already set after flush, no need to refresh

    return BulkResponse(
        success_count=len(results),
        failed_count=len(errors),
        results=results,
        errors=errors,
    )


@router.patch("/bulk/status", response_model=BulkResponse)
def bulk_update_status(
    payload: BulkStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> BulkResponse:
    """Update status for multiple tasks."""
    updated = (
        db.query(Task)
        .filter(
            Task.id.in_(payload.task_ids),
            Task.created_by == current_user.id,
        )
        .update({"status": payload.status.value}, synchronize_session="fetch")
    )
    db.commit()
    return BulkResponse(
        success_count=updated,
        failed_count=len(payload.task_ids) - updated,
        results=[{"task_id": str(tid), "status": payload.status.value} for tid in payload.task_ids[:updated]],
        errors=[],
    )


@router.patch("/bulk/priority", response_model=BulkResponse)
def bulk_update_priority(
    payload: BulkPriorityUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> BulkResponse:
    """Update priority for multiple tasks."""
    updated = (
        db.query(Task)
        .filter(
            Task.id.in_(payload.task_ids),
            Task.created_by == current_user.id,
        )
        .update({"priority": payload.priority.value}, synchronize_session="fetch")
    )
    db.commit()
    return BulkResponse(
        success_count=updated,
        failed_count=len(payload.task_ids) - updated,
        results=[{"task_id": str(tid), "priority": payload.priority.value} for tid in payload.task_ids[:updated]],
        errors=[],
    )


@router.delete("/bulk/delete", response_model=BulkResponse)
def bulk_delete_tasks(
    payload: BulkDeleteRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> BulkResponse:
    """Delete multiple tasks."""
    deleted = (
        db.query(Task)
        .filter(
            Task.id.in_(payload.task_ids),
            Task.created_by == current_user.id,
        )
        .delete(synchronize_session="fetch")
    )
    db.commit()
    return BulkResponse(
        success_count=deleted,
        failed_count=len(payload.task_ids) - deleted,
        results=[{"task_id": str(tid)} for tid in payload.task_ids[:deleted]],
        errors=[],
    )
