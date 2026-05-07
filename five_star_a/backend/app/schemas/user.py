from __future__ import annotations

from datetime import datetime
from typing import List
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, constr


class UserBase(BaseModel):
    email: EmailStr
    username: constr(min_length=3, max_length=100)
    full_name: str | None = None


class UserPreferences(BaseModel):
    theme: str = "light"
    language: str = "en"
    timezone: str = "UTC"
    notifications: dict = Field(default_factory=dict)
    default_view: str = "list"


class UserCreate(UserBase):
    password: constr(min_length=8)


class UserUpdate(BaseModel):
    full_name: str | None = None
    avatar_url: str | None = None
    preferences: UserPreferences | None = None
    timezone: str | None = None


class UserResponse(BaseModel):
    id: UUID
    email: str
    username: str
    full_name: str | None = None
    avatar_url: str | None = None
    role: str
    is_active: bool
    is_verified: bool
    created_at: datetime
    last_login_at: datetime | None = None
    two_factor_enabled: bool
    preferences: dict = Field(default_factory=dict)
    timezone: str

    model_config = ConfigDict(from_attributes=True)


class UserPublicProfile(BaseModel):
    id: UUID
    username: str
    full_name: str | None = None
    avatar_url: str | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class UserListResponse(BaseModel):
    users: List[UserResponse]
    total: int
    page: int
    page_size: int


class UserStats(BaseModel):
    total_tasks: int
    completed_tasks: int
    completion_rate: float
    productivity_score: float
    current_streak: int
