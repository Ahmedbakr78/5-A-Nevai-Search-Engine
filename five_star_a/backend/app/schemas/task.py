from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import List
from uuid import UUID

from pydantic import BaseModel, ConfigDict, conint, constr


class TaskStatus(str, Enum):
    TODO = "todo"
    IN_PROGRESS = "in_progress"
    DONE = "done"


class TaskPriority(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    URGENT = "urgent"


class TaskRecurrenceRule(str, Enum):
    DAILY = "daily"
    WEEKLY = "weekly"
    MONTHLY = "monthly"


class TaskBase(BaseModel):
    title: constr(min_length=1, max_length=500)
    description: str | None = None
    priority: TaskPriority = TaskPriority.MEDIUM
    difficulty: conint(ge=1, le=10) = 1
    urgency: conint(ge=1, le=10) = 1
    importance: conint(ge=1, le=10) = 1


class TaskCreate(TaskBase):
    project_id: UUID
    assigned_to: UUID | None = None
    due_date: datetime | None = None
    location: str | None = None
    recurrence_rule: TaskRecurrenceRule | None = None


class TaskUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    status: TaskStatus | None = None
    priority: TaskPriority | None = None
    assigned_to: UUID | None = None
    due_date: datetime | None = None
    difficulty: conint(ge=1, le=10) | None = None
    urgency: conint(ge=1, le=10) | None = None
    importance: conint(ge=1, le=10) | None = None
    location: str | None = None
    recurrence_rule: TaskRecurrenceRule | None = None


class TaskStatusUpdate(BaseModel):
    status: TaskStatus


class TaskResponse(BaseModel):
    id: UUID
    title: str
    description: str | None = None
    status: str
    priority: str
    difficulty: int
    urgency: int
    importance: int
    project_id: UUID
    assigned_to: UUID | None = None
    created_by: UUID
    location: str | None = None
    recurrence_rule: str | None = None
    created_at: datetime
    due_date: datetime | None = None

    model_config = ConfigDict(from_attributes=True)


class TaskListResponse(BaseModel):
    tasks: List[TaskResponse]
    total: int


class TaskFilterRequest(BaseModel):
    status: TaskStatus | None = None
    priority: TaskPriority | None = None
    assigned_to: UUID | None = None
    project_id: UUID | None = None
    skip: int = 0
    limit: int = 50
