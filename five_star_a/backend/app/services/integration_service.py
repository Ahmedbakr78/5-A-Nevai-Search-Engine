"""Integration service - manage provider connections."""

from __future__ import annotations

from uuid import UUID

from sqlalchemy.orm import Session

from app.models.integration import Integration


def list_integrations(db: Session, user_id: UUID) -> list[Integration]:
    """List all integrations for a user."""
    return db.query(Integration).filter(Integration.user_id == user_id).all()


def connect_integration(
    db: Session,
    user_id: UUID,
    provider: str,
    settings_payload: dict | None = None,
) -> Integration:
    """Connect or update an integration for a user."""
    integration = (
        db.query(Integration)
        .filter(Integration.user_id == user_id, Integration.provider == provider)
        .first()
    )

    if integration:
        integration.is_active = True
        integration.settings = settings_payload or integration.settings
    else:
        integration = Integration(
            user_id=user_id,
            provider=provider,
            settings=settings_payload or {},
        )
        db.add(integration)

    db.commit()
    db.refresh(integration)
    return integration
