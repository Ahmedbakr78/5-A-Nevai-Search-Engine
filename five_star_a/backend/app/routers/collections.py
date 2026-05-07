from __future__ import annotations

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.collection import CollectionCreate, CollectionResponse
from app.services import collection_service
from app.utils.dependencies import get_current_active_user

router = APIRouter(prefix="/collections", tags=["collections"])


@router.get("", response_model=list[CollectionResponse])
def list_collections(
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> list[CollectionResponse]:
	collections = collection_service.list_collections(db, current_user.id)
	return [CollectionResponse.model_validate(collection) for collection in collections]


@router.post("", response_model=CollectionResponse, status_code=status.HTTP_201_CREATED)
def create_collection(
	payload: CollectionCreate,
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> CollectionResponse:
	collection = collection_service.create_collection(db, current_user.id, payload)
	return CollectionResponse.model_validate(collection)
