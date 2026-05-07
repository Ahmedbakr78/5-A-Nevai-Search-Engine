from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.common import MessageResponse
from app.schemas.auth import RegisterRequest, RegisterResponse
from app.schemas.user import UserListResponse, UserResponse, UserUpdate
from app.services import auth_service, user_service
from app.utils.dependencies import get_current_active_user
from app.utils.helpers import build_avatar_url

router = APIRouter(prefix="/users", tags=["users"])


def _is_admin(user: User) -> bool:
	role = user.role.value if hasattr(user.role, "value") else str(user.role)
	return role == "admin"


@router.post("", status_code=status.HTTP_201_CREATED)
def create_user(
	payload: RegisterRequest,
	db: Session = Depends(get_db),
) -> dict:
	result = auth_service.register_user(db, payload)
	return RegisterResponse.model_validate(result).model_dump()


@router.get("", response_model=UserListResponse)
def list_all_users(
	page: int = Query(1, ge=1),
	page_size: int = Query(20, ge=1, le=200),
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> UserListResponse:
	if not _is_admin(current_user):
		raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")

	skip = (page - 1) * page_size
	users, total = user_service.list_users(db, skip=skip, limit=page_size)
	return UserListResponse(users=[UserResponse.model_validate(user) for user in users], total=total, page=page, page_size=page_size)


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_active_user)) -> UserResponse:
	return UserResponse.model_validate(current_user)


@router.get("/search", response_model=UserListResponse)
def search_users(
	q: str,
	page: int = Query(1, ge=1),
	page_size: int = Query(20, ge=1, le=100),
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> UserListResponse:
	skip = (page - 1) * page_size
	users, total = user_service.search_users(db, q=q, skip=skip, limit=page_size)
	return UserListResponse(users=[UserResponse.model_validate(user) for user in users], total=total, page=page, page_size=page_size)


@router.get("/{user_id}", response_model=UserResponse)
def get_user_by_id(
	user_id: UUID,
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> UserResponse:
	user = user_service.get_user_by_id(db, user_id)
	return UserResponse.model_validate(user)


@router.put("/{user_id}", response_model=UserResponse)
def update_user(
	user_id: UUID,
	payload: UserUpdate,
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> UserResponse:
	if current_user.id != user_id and not _is_admin(current_user):
		raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot update another user")

	user = user_service.get_user_by_id(db, user_id)
	updated = user_service.update_user(db, user, payload)
	return UserResponse.model_validate(updated)


@router.delete("/{user_id}", response_model=MessageResponse)
def delete_user(
	user_id: UUID,
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> MessageResponse:
	if current_user.id != user_id and not _is_admin(current_user):
		raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot delete another user")

	user = user_service.get_user_by_id(db, user_id)
	user_service.delete_user(db, user)
	return MessageResponse(message="User deleted successfully")


@router.post("/avatar", response_model=MessageResponse)
def upload_avatar(
	avatar: UploadFile = File(...),
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> MessageResponse:
	current_user.avatar_url = build_avatar_url(avatar.filename)
	db.commit()
	return MessageResponse(message="Profile picture uploaded successfully")
