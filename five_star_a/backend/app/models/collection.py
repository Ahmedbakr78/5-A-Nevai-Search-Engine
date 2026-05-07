from __future__ import annotations

import enum
import uuid

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Enum as SQLEnum,
    ForeignKey,
    JSON,
    String,
    Table,
    Text,
    Uuid,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


user_collections = Table(
    "user_collections",
    Base.metadata,
    Column("user_id", Uuid(as_uuid=True), ForeignKey("users.id"), primary_key=True),
    Column("collection_id", Uuid(as_uuid=True), ForeignKey("collections.id"), primary_key=True),
    Column("joined_at", DateTime(timezone=True), server_default=func.now(), nullable=False),
)

collection_projects = Table(
    "collection_projects",
    Base.metadata,
    Column("collection_id", Uuid(as_uuid=True), ForeignKey("collections.id"), primary_key=True),
    Column("project_id", Uuid(as_uuid=True), ForeignKey("projects.id"), primary_key=True),
)


class CollectionView(str, enum.Enum):
    list = "list"
    kanban = "kanban"
    grid = "grid"
    planner = "planner"
    skyline = "skyline"
    calendar = "calendar"
    stream = "stream"
    matrix = "matrix"
    workload = "workload"
    map = "map"


class Collection(Base):
    __tablename__ = "collections"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(300), index=True, nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    icon: Mapped[str | None] = mapped_column(String(50), nullable=True)
    color: Mapped[str] = mapped_column(String(7), default="#000000", nullable=False)
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id"), nullable=False)
    default_view: Mapped[CollectionView] = mapped_column(
        SQLEnum(CollectionView, name="collection_view"), default=CollectionView.list, nullable=False
    )
    is_shared: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_template: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    pin_protected: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    pin_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    settings: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    order_index: Mapped[int] = mapped_column(default=0, nullable=False)
    created_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[DateTime | None] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    owner: Mapped["User"] = relationship(
        "User", back_populates="owned_collections", foreign_keys=[user_id]
    )
    collaborators: Mapped[list["User"]] = relationship(
        "User", secondary=user_collections, back_populates="collections"
    )
    projects: Mapped[list["Project"]] = relationship(
        "Project", secondary=collection_projects, back_populates="collections"
    )

    def __repr__(self) -> str:
        return f"Collection(id={self.id}, name={self.name})"
