from __future__ import annotations

from uuid import UUID

from sqlalchemy.orm import Session

from app.models.label import Label
from app.schemas.label import LabelCreate


def list_labels(db: Session, user_id: UUID) -> list[Label]:
	return db.query(Label).filter(Label.user_id == user_id).order_by(Label.name.asc()).all()


def create_label(db: Session, user_id: UUID, payload: LabelCreate) -> Label:
	label = Label(user_id=user_id, **payload.model_dump())
	db.add(label)
	db.commit()
	db.refresh(label)
	return label
