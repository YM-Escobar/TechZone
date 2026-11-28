import logging
from typing import Any

from sqlalchemy.orm import Session

from app.core.request_context import current_ip
from app.Models.audit import AuditLog
from app.Models.user import User
from app.Repository.audit_repository import AuditRepository
from app.Schema.common_schema import PageResult

logger = logging.getLogger("techzone.audit")

# Acciones auditadas (RN-012)
AUDIT_ACTIONS = (
    "login", "login_google", "login_blocked", "logout", "logout_all",
    "password_change", "password_reset", "password_set",
    "user_role_change", "user_status_change",
    "product_create", "product_update", "product_delete",
    "report_resolve",
)


class AuditService:
    def __init__(self, db: Session):
        self.logs = AuditRepository(db)

    def record(
        self,
        action: str,
        actor: User | int | None = None,
        entity: str | None = None,
        entity_id: int | None = None,
        details: dict[str, Any] | None = None,
    ) -> None:
        """Registra la acción; si falla, solo se escribe en el log (la auditoría no rompe la operación)."""
        actor_id = actor.id if isinstance(actor, User) else actor
        try:
            self.logs.add(AuditLog(
                actor_id=actor_id, action=action, entity=entity, entity_id=entity_id,
                ip=current_ip(), details=details or {},
            ))
        except Exception:  # pragma: no cover - depende de la base
            self.logs.db.rollback()
            logger.exception("No se pudo registrar la auditoría %s", action)

    def list_logs(self, skip: int, limit: int, **filters) -> PageResult[AuditLog]:
        items, total = self.logs.list(skip, limit, **filters)
        return PageResult(items, total, skip, limit)

    def actions(self) -> list[str]:
        return sorted(set(AUDIT_ACTIONS) | set(self.logs.actions()))
