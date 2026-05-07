from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.common import MessageResponse
from app.schemas.task import (
	TaskCreate,
	TaskFilterRequest,
	TaskListResponse,
	TaskPriority,
	TaskResponse,
	TaskStatus,
	TaskStatusUpdate,
	TaskUpdate,
)
from app.services import email_service, task_service
from app.utils.dependencies import get_current_active_user

router = APIRouter(prefix="/tasks", tags=["tasks"])


class TaskAssignRequest(BaseModel):
	user_id: UUID


class VoiceTaskRequest(BaseModel):
	project_id: UUID
	text: str


class EmailTaskRequest(BaseModel):
	project_id: UUID
	subject: str
	body: str


class RecurrenceRunResponse(BaseModel):
	generated: list[TaskResponse]
	count: int


@router.get("", response_model=TaskListResponse)
def list_tasks(
	status_filter: TaskStatus | None = Query(None, alias="status"),
	priority_filter: TaskPriority | None = Query(None, alias="priority"),
	assigned_to: UUID | None = None,
	project_id: UUID | None = None,
	q: str | None = Query(None, description="Search in title/description"),
	skip: int = Query(0, ge=0),
	limit: int = Query(50, ge=1, le=1000),
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> TaskListResponse:
	filters = TaskFilterRequest(
		status=status_filter,
		priority=priority_filter,
		assigned_to=assigned_to,
		project_id=project_id,
		skip=skip,
		limit=limit,
	)
	tasks, total = task_service.list_tasks(db, filters, current_user=current_user, search=q)
	return TaskListResponse(tasks=[TaskResponse.model_validate(task) for task in tasks], total=total)


@router.post("", response_model=TaskResponse, status_code=status.HTTP_201_CREATED)
def create_task(
	payload: TaskCreate,
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> TaskResponse:
	task = task_service.create_task(db, current_user.id, payload)
	return TaskResponse.model_validate(task)


@router.post("/voice", response_model=TaskResponse, status_code=status.HTTP_201_CREATED)
def create_task_from_voice(
	payload: VoiceTaskRequest,
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> TaskResponse:
	task = task_service.create_task_from_text(db, current_user.id, payload.project_id, payload.text)
	return TaskResponse.model_validate(task)


@router.post("/email", response_model=TaskResponse, status_code=status.HTTP_201_CREATED)
def create_task_from_email(
	payload: EmailTaskRequest,
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> TaskResponse:
	parsed = email_service.parse_email_to_task(payload.subject, payload.body)
	task = task_service.create_task(
		db,
		current_user.id,
		TaskCreate(
			title=parsed["title"],
			description=parsed["description"],
			priority=parsed["priority"],
			project_id=payload.project_id,
		),
	)
	return TaskResponse.model_validate(task)


@router.post("/recurrence/run", response_model=RecurrenceRunResponse)
def run_recurrence_generation(
	limit: int = Query(100, ge=1, le=500),
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> RecurrenceRunResponse:
	generated = task_service.run_recurrence_generation(db, current_user.id, limit=limit)
	items = [TaskResponse.model_validate(task) for task in generated]
	return RecurrenceRunResponse(generated=items, count=len(items))


@router.get("/{task_id}", response_model=TaskResponse)
def get_task(
	task_id: UUID,
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> TaskResponse:
	task = task_service.get_task(db, task_id)
	if task.created_by != current_user.id and task.assigned_to != current_user.id:
		role = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
		if role != "admin":
			raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Permission denied")
	return TaskResponse.model_validate(task)


@router.put("/{task_id}", response_model=TaskResponse)
def update_task(
	task_id: UUID,
	payload: TaskUpdate,
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> TaskResponse:
	task = task_service.get_task(db, task_id)
	if task.created_by != current_user.id:
		raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Permission denied")

	updated = task_service.update_task(db, task, payload, actor_id=current_user.id)
	return TaskResponse.model_validate(updated)


@router.delete("/{task_id}", response_model=MessageResponse)
def delete_task(
	task_id: UUID,
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> MessageResponse:
	task = task_service.get_task(db, task_id)
	if task.created_by != current_user.id:
		raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Permission denied")

	task_service.delete_task(db, task)
	return MessageResponse(message="Task deleted successfully")


@router.patch("/{task_id}/status", response_model=TaskResponse)
def patch_task_status(
	task_id: UUID,
	payload: TaskStatusUpdate,
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> TaskResponse:
	task = task_service.get_task(db, task_id)
	if task.created_by != current_user.id and task.assigned_to != current_user.id:
		raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Permission denied")

	updated, _generated = task_service.update_task_status(db, task, payload.status, actor_id=current_user.id)
	return TaskResponse.model_validate(updated)


@router.post("/{task_id}/assign", response_model=TaskResponse)
def assign_task(
	task_id: UUID,
	payload: TaskAssignRequest,
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> TaskResponse:
	task = task_service.get_task(db, task_id)
	if task.created_by != current_user.id:
		raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only creator can assign task")

	updated = task_service.assign_task(db, task, payload.user_id)
	return TaskResponse.model_validate(updated)


@router.post("/{task_id}/recurrence/next", response_model=TaskResponse)
def generate_next_recurring_task(
	task_id: UUID,
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> TaskResponse:
	task = task_service.get_task(db, task_id)
	role = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
	if task.created_by != current_user.id and role != "admin":
		raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Permission denied")

	next_task = task_service.generate_next_recurring_task(db, task)
	return TaskResponse.model_validate(next_task)
