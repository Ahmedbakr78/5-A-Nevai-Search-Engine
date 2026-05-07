from __future__ import annotations

import calendar
from datetime import datetime, timedelta
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.models.notification import NotificationType
from app.models.task import Task, TaskStatus as TaskStatusModel
from app.models.user import User
from app.schemas.task import TaskCreate, TaskFilterRequest, TaskStatus, TaskUpdate
from app.utils.nlp_parser import parse_natural_language_task

# Valid status transitions: from_status -> [allowed_to_statuses]
VALID_STATUS_TRANSITIONS = {
    TaskStatus.TODO: {TaskStatus.IN_PROGRESS, TaskStatus.DONE},
    TaskStatus.IN_PROGRESS: {TaskStatus.DONE},
    TaskStatus.DONE: set(),  # No backward transitions allowed
}


def validate_status_transition(current_status: TaskStatus, new_status: TaskStatus) -> None:
    """Validate that status transitions follow business rules.
    
    Rules:
    - todo -> in_progress, todo -> done (allowed)
    - in_progress -> done (allowed)
    - done -> anything (NOT allowed - no backward transitions)
    """
    current = current_status if isinstance(current_status, TaskStatus) else TaskStatus(current_status)
    new = new_status if isinstance(new_status, TaskStatus) else TaskStatus(new_status)
    
    if current == new:
        return  # No change needed
    
    allowed_transitions = VALID_STATUS_TRANSITIONS.get(current, set())
    if new not in allowed_transitions:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid status transition from '{current.value}' to '{new.value}'. "
                   f"Allowed transitions: {', '.join(t.value for t in allowed_transitions) or 'none'}",
        )


VALID_RECURRENCE_RULES = {"daily", "weekly", "monthly"}


def _normalize_recurrence_rule(rule: str | None) -> str | None:
	if rule is None:
		return None

	normalized = rule.strip().lower()
	if not normalized:
		return None
	if normalized not in VALID_RECURRENCE_RULES:
		raise HTTPException(
			status_code=status.HTTP_400_BAD_REQUEST,
			detail="recurrence_rule must be one of: daily, weekly, monthly",
		)
	return normalized


def _advance_month(value: datetime) -> datetime:
	year = value.year + (1 if value.month == 12 else 0)
	month = 1 if value.month == 12 else value.month + 1
	day = min(value.day, calendar.monthrange(year, month)[1])
	return value.replace(year=year, month=month, day=day)


def _next_due_date(base_date: datetime, recurrence_rule: str) -> datetime:
	if recurrence_rule == "daily":
		return base_date + timedelta(days=1)
	if recurrence_rule == "weekly":
		return base_date + timedelta(weeks=1)
	if recurrence_rule == "monthly":
		return _advance_month(base_date)

	raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported recurrence rule")


def _notify_task_assignment(db: Session, task: Task, assignee_id: UUID) -> None:
	from app.services import notification_service

	if assignee_id == task.created_by:
		return

	notification_service.create_notification(
		db,
		user_id=assignee_id,
		title="New task assigned",
		message=f"You were assigned to '{task.title}'.",
		notification_type=NotificationType.task_assigned,
		related_task_id=task.id,
		extra_data={"project_id": str(task.project_id)},
		commit=False,
	)


def _notify_task_completion(db: Session, task: Task, actor_id: UUID) -> None:
	from app.services import notification_service

	recipient_ids: set[UUID] = set()
	if task.created_by != actor_id:
		recipient_ids.add(task.created_by)
	if task.assigned_to and task.assigned_to != actor_id:
		recipient_ids.add(task.assigned_to)

	for recipient_id in recipient_ids:
		notification_service.create_notification(
			db,
			user_id=recipient_id,
			title="Task completed",
			message=f"Task '{task.title}' was marked as done.",
			notification_type=NotificationType.task_completed,
			related_task_id=task.id,
			extra_data={"project_id": str(task.project_id), "completed_by": str(actor_id)},
			commit=False,
		)


def _notify_recurring_task_generated(db: Session, source_task: Task, recurring_task: Task) -> None:
	from app.services import notification_service

	recipient_ids: set[UUID] = {source_task.created_by}
	if source_task.assigned_to:
		recipient_ids.add(source_task.assigned_to)

	due_text = recurring_task.due_date.isoformat() if recurring_task.due_date else "no due date"
	for recipient_id in recipient_ids:
		notification_service.create_notification(
			db,
			user_id=recipient_id,
			title="Recurring task generated",
			message=f"A new recurring copy of '{source_task.title}' was created (due {due_text}).",
			notification_type=NotificationType.recurring_generated,
			related_task_id=recurring_task.id,
			extra_data={"source_task_id": str(source_task.id)},
			commit=False,
		)


def _create_next_recurring_task(db: Session, task: Task) -> Task | None:
	recurrence_rule = _normalize_recurrence_rule(task.recurrence_rule)
	if recurrence_rule is None:
		return None

	already_generated = db.query(Task.id).filter(Task.parent_task_id == task.id).first()
	if already_generated:
		return None

	base_date = task.due_date or task.completed_at or datetime.utcnow()
	next_due = _next_due_date(base_date, recurrence_rule)

	next_task = Task(
		title=task.title,
		description=task.description,
		priority=task.priority,
		difficulty=task.difficulty,
		urgency=task.urgency,
		importance=task.importance,
		project_id=task.project_id,
		assigned_to=task.assigned_to,
		created_by=task.created_by,
		due_date=next_due,
		location=task.location,
		recurrence_rule=recurrence_rule,
		parent_task_id=task.id,
		order_index=task.order_index,
	)
	next_task.labels = list(task.labels)
	db.add(next_task)
	db.flush()

	_notify_recurring_task_generated(db, task, next_task)
	return next_task


def list_tasks(
    db: Session,
    filters: TaskFilterRequest,
    current_user: User,
    search: str | None = None,
) -> tuple[list[Task], int]:
	query = db.query(Task)
	role = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)

	if role != "admin":
		query = query.filter(or_(Task.created_by == current_user.id, Task.assigned_to == current_user.id))

	if filters.status is not None:
		query = query.filter(Task.status == filters.status.value)
	if filters.priority is not None:
		query = query.filter(Task.priority == filters.priority.value)
	if filters.assigned_to is not None:
		query = query.filter(Task.assigned_to == filters.assigned_to)
	if filters.project_id is not None:
		query = query.filter(Task.project_id == filters.project_id)
	if search:
		query = query.filter(or_(Task.title.ilike(f"%{search}%"), Task.description.ilike(f"%{search}%")))

	total = query.count()
	tasks = query.order_by(Task.created_at.desc()).offset(filters.skip).limit(filters.limit).all()
	return tasks, total


def get_task(db: Session, task_id: UUID) -> Task:
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    return task


def create_task(db: Session, creator_id: UUID, payload: TaskCreate) -> Task:
	task = Task(
		created_by=creator_id,
		title=payload.title,
		description=payload.description,
		priority=payload.priority.value,
		difficulty=payload.difficulty,
		urgency=payload.urgency,
		importance=payload.importance,
		project_id=payload.project_id,
		assigned_to=payload.assigned_to,
		due_date=payload.due_date,
		location=payload.location,
		recurrence_rule=_normalize_recurrence_rule(payload.recurrence_rule.value if payload.recurrence_rule else None),
	)
	db.add(task)
	db.flush()

	if task.assigned_to:
		_notify_task_assignment(db, task, task.assigned_to)

	db.commit()
	db.refresh(task)
	return task


def update_task(db: Session, task: Task, payload: TaskUpdate, actor_id: UUID | None = None) -> Task:
	old_assignee = task.assigned_to
	data = payload.model_dump(exclude_unset=True)

	if "recurrence_rule" in data:
		recurrence_value = payload.recurrence_rule.value if payload.recurrence_rule is not None else None
		data["recurrence_rule"] = _normalize_recurrence_rule(recurrence_value)

	for key, value in data.items():
		setattr(task, key, value)

	if task.assigned_to and task.assigned_to != old_assignee and task.assigned_to != actor_id:
		_notify_task_assignment(db, task, task.assigned_to)

	db.commit()
	db.refresh(task)
	return task


def delete_task(db: Session, task: Task) -> None:
    db.delete(task)
    db.commit()


def update_task_status(db: Session, task: Task, status_value: TaskStatus, actor_id: UUID) -> tuple[Task, Task | None]:
	# Validate status transition
	current_status = TaskStatus(task.status.value if hasattr(task.status, "value") else str(task.status))
	validate_status_transition(current_status, status_value)
	
	previous_status = task.status.value if hasattr(task.status, "value") else str(task.status)
	task.status = status_value.value

	if status_value == TaskStatus.DONE:
		task.completed_at = datetime.utcnow()
	else:
		task.completed_at = None

	generated_task: Task | None = None
	status_changed = previous_status != status_value.value

	if status_changed and status_value == TaskStatus.DONE:
		_notify_task_completion(db, task, actor_id)
		generated_task = _create_next_recurring_task(db, task)

	db.commit()
	db.refresh(task)
	if generated_task is not None:
		db.refresh(generated_task)

	return task, generated_task


def assign_task(db: Session, task: Task, assignee_id: UUID) -> Task:
	task.assigned_to = assignee_id
	_notify_task_assignment(db, task, assignee_id)
	db.commit()
	db.refresh(task)
	return task


def create_task_from_text(db: Session, creator_id: UUID, project_id: UUID, text: str) -> Task:
	parsed = parse_natural_language_task(text)
	task = Task(
		title=parsed["title"],
		description=parsed["description"],
		priority=parsed["priority"],
		due_date=parsed["due_date"],
		project_id=project_id,
		created_by=creator_id,
	)
	db.add(task)
	db.commit()
	db.refresh(task)
	return task


def generate_next_recurring_task(db: Session, task: Task) -> Task:
	if task.status != TaskStatusModel.done:
		raise HTTPException(
			status_code=status.HTTP_400_BAD_REQUEST,
			detail="Recurring instance can only be generated from completed task",
		)

	next_task = _create_next_recurring_task(db, task)
	if next_task is None:
		raise HTTPException(
			status_code=status.HTTP_409_CONFLICT,
			detail="Recurring task already generated or recurrence_rule missing",
		)

	db.commit()
	db.refresh(next_task)
	return next_task


def run_recurrence_generation(db: Session, user_id: UUID, limit: int = 100) -> list[Task]:
	source_tasks = (
		db.query(Task)
		.filter(
			Task.created_by == user_id,
			Task.status == TaskStatusModel.done,
			Task.recurrence_rule.is_not(None),
		)
		.order_by(Task.updated_at.desc(), Task.created_at.desc())
		.limit(limit)
		.all()
	)

	generated: list[Task] = []
	for source_task in source_tasks:
		next_task = _create_next_recurring_task(db, source_task)
		if next_task is not None:
			generated.append(next_task)

	if generated:
		db.commit()
		for task in generated:
			db.refresh(task)

	return generated
