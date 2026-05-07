from __future__ import annotations

from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.models.user import User
from app.schemas.user import UserUpdate


def list_users(db: Session, skip: int = 0, limit: int = 50) -> tuple[list[User], int]:
	query = db.query(User)
	total = query.count()
	users = query.offset(skip).limit(limit).all()
	return users, total


def get_user_by_id(db: Session, user_id: UUID) -> User:
	user = db.query(User).filter(User.id == user_id).first()
	if not user:
		raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
	return user


def search_users(db: Session, q: str, skip: int = 0, limit: int = 20) -> tuple[list[User], int]:
	query = db.query(User).filter(or_(User.username.ilike(f"%{q}%"), User.full_name.ilike(f"%{q}%")))
	total = query.count()
	users = query.offset(skip).limit(limit).all()
	return users, total


def update_user(db: Session, user: User, payload: UserUpdate) -> User:
	data = payload.model_dump(exclude_none=True)
	for key, value in data.items():
		setattr(user, key, value)
	db.commit()
	db.refresh(user)
	return user


def delete_user(db: Session, user: User) -> None:
	db.delete(user)
	db.commit()
