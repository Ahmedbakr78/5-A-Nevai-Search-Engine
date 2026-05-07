from __future__ import annotations

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.label import LabelCreate, LabelResponse
from app.services import label_service
from app.utils.dependencies import get_current_active_user

router = APIRouter(prefix="/labels", tags=["labels"])


@router.get("", response_model=list[LabelResponse])
def list_labels(
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> list[LabelResponse]:
	labels = label_service.list_labels(db, current_user.id)
	return [LabelResponse.model_validate(label) for label in labels]


@router.post("", response_model=LabelResponse, status_code=status.HTTP_201_CREATED)
def create_label(
	payload: LabelCreate,
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> LabelResponse:
	label = label_service.create_label(db, current_user.id, payload)
	return LabelResponse.model_validate(label)
