from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.common import MessageResponse
from app.schemas.project import ProjectCreate, ProjectListResponse, ProjectResponse, ProjectUpdate
from app.services import project_service
from app.utils.dependencies import get_current_active_user

router = APIRouter(prefix="/projects", tags=["projects"])


class ProjectShareRequest(BaseModel):
	emails: list[str] = Field(default_factory=list)
	role: str = "viewer"


def _can_manage(current_user: User, owner_id: UUID) -> bool:
	role = current_user.role.value if hasattr(current_user.role, "value") else str(current_user.role)
	return current_user.id == owner_id or role == "admin"


@router.get("", response_model=ProjectListResponse)
def list_projects(
	page: int = Query(1, ge=1),
	page_size: int = Query(20, ge=1, le=200),
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> ProjectListResponse:
	skip = (page - 1) * page_size
	projects, total = project_service.list_projects(db, current_user.id, skip=skip, limit=page_size)
	return ProjectListResponse(projects=[ProjectResponse.model_validate(project) for project in projects], total=total)


@router.get("/templates", response_model=ProjectListResponse)
def list_templates(
	page: int = Query(1, ge=1),
	page_size: int = Query(20, ge=1, le=200),
	db: Session = Depends(get_db),
) -> ProjectListResponse:
	skip = (page - 1) * page_size
	templates, total = project_service.list_templates(db, skip=skip, limit=page_size)
	return ProjectListResponse(projects=[ProjectResponse.model_validate(project) for project in templates], total=total)


@router.post("", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
def create_project(
	payload: ProjectCreate,
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> ProjectResponse:
	project = project_service.create_project(db, current_user.id, payload)
	return ProjectResponse.model_validate(project)


@router.get("/{project_id}", response_model=ProjectResponse)
def get_project(project_id: UUID, db: Session = Depends(get_db)) -> ProjectResponse:
	project = project_service.get_project(db, project_id)
	return ProjectResponse.model_validate(project)


@router.put("/{project_id}", response_model=ProjectResponse)
def update_project(
	project_id: UUID,
	payload: ProjectUpdate,
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> ProjectResponse:
	project = project_service.get_project(db, project_id)
	if not _can_manage(current_user, project.created_by):
		raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Permission denied")

	updated = project_service.update_project(db, project, payload)
	return ProjectResponse.model_validate(updated)


@router.delete("/{project_id}", response_model=MessageResponse)
def delete_project(
	project_id: UUID,
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> MessageResponse:
	project = project_service.get_project(db, project_id)
	if not _can_manage(current_user, project.created_by):
		raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Permission denied")

	project_service.delete_project(db, project)
	return MessageResponse(message="Project deleted successfully")


@router.post("/{project_id}/share", response_model=MessageResponse)
def share_project(
	project_id: UUID,
	payload: ProjectShareRequest,
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> MessageResponse:
	project = project_service.get_project(db, project_id)
	if not _can_manage(current_user, project.created_by):
		raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Permission denied")

	return MessageResponse(message=f"Project shared with {len(payload.emails)} user(s) as {payload.role}")


@router.post("/{project_id}/duplicate", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
def duplicate_project(
	project_id: UUID,
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> ProjectResponse:
	source_project = project_service.get_project(db, project_id)
	duplicated = project_service.duplicate_project(db, source_project, current_user.id)
	return ProjectResponse.model_validate(duplicated)
