from __future__ import annotations

from datetime import datetime
from typing import List
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, constr


VALID_VIEWS = {
    "list",
    "kanban",
    "grid",
    "planner",
    "skyline",
    "calendar",
    "stream",
    "matrix",
    "workload",
    "map",
}


class CollectionBase(BaseModel):
    name: constr(min_length=1, max_length=300)
    description: str | None = None
    icon: str | None = None
    color: constr(pattern=r"^#[0-9A-Fa-f]{6}$") = "#000000"
    default_view: str = "list"

    @field_validator("default_view")
    @classmethod
    def validate_view(cls, value: str) -> str:
        if value not in VALID_VIEWS:
            raise ValueError(f"default_view must be one of: {', '.join(sorted(VALID_VIEWS))}")
        return value


class CollectionCreate(CollectionBase):
    project_ids: List[UUID] = Field(default_factory=list)
    pin_protected: bool = False


class CollectionUpdate(BaseModel):
    name: constr(min_length=1, max_length=300) | None = None
    description: str | None = None
    default_view: str | None = None

    @field_validator("default_view")
    @classmethod
    def validate_optional_view(cls, value: str | None) -> str | None:
        if value is not None and value not in VALID_VIEWS:
            raise ValueError(f"default_view must be one of: {', '.join(sorted(VALID_VIEWS))}")
        return value


class CollectionResponse(BaseModel):
    id: UUID
    name: str
    description: str | None = None
    color: str
    default_view: str
    is_shared: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
