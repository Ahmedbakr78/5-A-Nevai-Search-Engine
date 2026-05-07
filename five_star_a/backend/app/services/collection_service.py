from __future__ import annotations

from uuid import UUID

from sqlalchemy.orm import Session

from app.models.collection import Collection
from app.models.project import Project
from app.schemas.collection import CollectionCreate


def list_collections(db: Session, user_id: UUID) -> list[Collection]:
	return db.query(Collection).filter(Collection.user_id == user_id).order_by(Collection.created_at.desc()).all()


def create_collection(db: Session, user_id: UUID, payload: CollectionCreate) -> Collection:
	data = payload.model_dump(exclude={"project_ids"})
	collection = Collection(user_id=user_id, **data)

	if payload.project_ids:
		projects = db.query(Project).filter(Project.id.in_(payload.project_ids)).all()
		collection.projects = projects

	db.add(collection)
	db.commit()
	db.refresh(collection)
	return collection
