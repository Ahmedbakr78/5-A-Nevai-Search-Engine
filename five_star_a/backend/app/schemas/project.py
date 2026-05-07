from __future__ import annotations

from datetime import datetime
from typing import List
from uuid import UUID

from pydantic import BaseModel, ConfigDict, constr


class ProjectBase(BaseModel):
    name: constr(min_length=1, max_length=300)
    description: str | None = None
    color: constr(pattern=r"^#[0-9A-Fa-f]{6}$") = "#000000"
    icon: str | None = None


class ProjectCreate(ProjectBase):
    pass


class ProjectUpdate(BaseModel):
    name: constr(min_length=1, max_length=300) | None = None
    description: str | None = None
    color: constr(pattern=r"^#[0-9A-Fa-f]{6}$") | None = None
    icon: str | None = None


class ProjectResponse(BaseModel):
    id: UUID
    name: str
    description: str | None = None
    color: str
    icon: str | None = None
    created_by: UUID
    is_active: bool
    created_at: datetime
    updated_at: datetime | None = None
    task_count: int = 0

    model_config = ConfigDict(from_attributes=True)


class ProjectListResponse(BaseModel):
    projects: List[ProjectResponse]
    total: int
