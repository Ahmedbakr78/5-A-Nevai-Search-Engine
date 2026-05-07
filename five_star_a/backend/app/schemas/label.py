from __future__ import annotations

from uuid import UUID

from pydantic import BaseModel, ConfigDict, constr


class LabelBase(BaseModel):
    name: constr(min_length=1, max_length=100)
    color: constr(pattern=r"^#[0-9A-Fa-f]{6}$") = "#000000"


class LabelCreate(LabelBase):
    icon: str | None = None


class LabelResponse(BaseModel):
    id: UUID
    name: str
    color: str
    usage_count: int

    model_config = ConfigDict(from_attributes=True)
