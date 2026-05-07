from __future__ import annotations

import secrets
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.schemas.auth import (
	LoginRequest,
	OAuth2LoginRequest,
	RefreshTokenRequest,
	RegisterRequest,
	RegisterResponse,
	Token,
	TwoFactorSetupResponse,
	TwoFactorVerifyRequest,
)
from app.schemas.common import MessageResponse
from app.schemas.user import UserResponse
from app.services import auth_service
from app.utils.dependencies import get_current_active_user
from app.utils.security import verify_google_oauth_code

router = APIRouter(prefix="/auth", tags=["auth"])


class DeviceLogoutRequest(BaseModel):
	device_id: UUID


@router.post("/register", response_model=RegisterResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)) -> RegisterResponse:
	user = auth_service.register_user(db, payload)
	token = auth_service.issue_token_pair(db, user)
	return RegisterResponse(user=UserResponse.model_validate(user), token=token)


@router.post("/login", response_model=Token)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> Token:
	user = auth_service.authenticate_user(db, payload)
	return auth_service.issue_token_pair(db, user)


@router.post("/oauth", response_model=Token)
async def oauth_login(payload: OAuth2LoginRequest, db: Session = Depends(get_db)) -> Token:
	if payload.provider.lower() != "google":
		raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only google OAuth is supported")

	oauth_data = await verify_google_oauth_code(payload.code, payload.redirect_uri)
	email = oauth_data.get("email") or f"google_{secrets.token_hex(4)}@oauth.local"
	username = email.split("@")[0]

	user = db.query(User).filter(User.email == email).first()
	if not user:
		fake_password = secrets.token_urlsafe(16)
		user = auth_service.register_user(
			db,
			RegisterRequest(
				email=email,
				username=username,
				password=fake_password,
				confirm_password=fake_password,
				full_name=oauth_data.get("name"),
			),
		)

	return auth_service.issue_token_pair(db, user)


@router.post("/refresh", response_model=Token)
def refresh(payload: RefreshTokenRequest, db: Session = Depends(get_db)) -> Token:
	return auth_service.refresh_access_token(db, payload.refresh_token)


@router.post("/2fa/setup", response_model=TwoFactorSetupResponse)
def setup_two_factor(
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> TwoFactorSetupResponse:
	return auth_service.setup_two_factor(db, current_user)


@router.post("/2fa/verify", response_model=MessageResponse)
def verify_two_factor(
	payload: TwoFactorVerifyRequest,
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> MessageResponse:
	valid = auth_service.verify_two_factor(db, current_user, payload.code)
	if not valid:
		raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid verification code")
	return MessageResponse(message="2FA enabled successfully")


@router.post("/logout/device", response_model=MessageResponse)
def logout_device(
	payload: DeviceLogoutRequest,
	db: Session = Depends(get_db),
	current_user: User = Depends(get_current_active_user),
) -> MessageResponse:
	revoked = auth_service.logout_remote_device(db, current_user, payload.device_id)
	return MessageResponse(message=f"Revoked {revoked} token(s) for the selected device")
