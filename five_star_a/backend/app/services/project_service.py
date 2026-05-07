from __future__ import annotations

from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.project import Project
from app.schemas.project import ProjectCreate, ProjectUpdate


def list_projects(db: Session, user_id: UUID, skip: int = 0, limit: int = 50) -> tuple[list[Project], int]:
	query = db.query(Project).filter(Project.created_by == user_id)
	total = query.count()
	projects = query.offset(skip).limit(limit).all()
	return projects, total


def get_project(db: Session, project_id: UUID) -> Project:
	project = db.query(Project).filter(Project.id == project_id).first()
	if not project:
		raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
	return project


def create_project(db: Session, user_id: UUID, payload: ProjectCreate) -> Project:
	project = Project(created_by=user_id, **payload.model_dump())
	db.add(project)
	db.commit()
	db.refresh(project)
	return project


def update_project(db: Session, project: Project, payload: ProjectUpdate) -> Project:
	data = payload.model_dump(exclude_none=True)
	for key, value in data.items():
		setattr(project, key, value)
	db.commit()
	db.refresh(project)
	return project


def delete_project(db: Session, project: Project) -> None:
	db.delete(project)
	db.commit()


def list_templates(db: Session, skip: int = 0, limit: int = 50) -> tuple[list[Project], int]:
	query = db.query(Project).filter(Project.is_template.is_(True))
	total = query.count()
	templates = query.offset(skip).limit(limit).all()
	return templates, total


def duplicate_project(db: Session, project: Project, user_id: UUID) -> Project:
	duplicate = Project(
		name=f"{project.name} (Copy)",
		description=project.description,
		color=project.color,
		icon=project.icon,
		created_by=user_id,
		settings=project.settings or {},
		is_template=False,
		template_category=project.template_category,
	)
	db.add(duplicate)
	db.commit()
	db.refresh(duplicate)
	return duplicate
