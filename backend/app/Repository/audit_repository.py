from __future__ import annotations

from datetime import datetime

from sqlalchemy import delete, func, select

from app.Models.audit import AuditLog, LoginAttempt
from app.Repository.base_repository import BaseRepository


class AuditRepository(BaseRepository[AuditLog]):
    model = AuditLog

    def list(
        self,
        skip: int,
        limit: int,
        actor_id: int | None = None,
        action: str | None = None,
        entity: str | None = None,
        date_from: datetime | None = None,
        date_to: datetime | None = None,
    ) -> tuple[list[AuditLog], int]:
        stmt = select(AuditLog).order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        if actor_id is not None:
            stmt = stmt.where(AuditLog.actor_id == actor_id)
        if action:
            stmt = stmt.where(AuditLog.action == action)
        if entity:
            stmt = stmt.where(AuditLog.entity == entity)
        if date_from is not None:
            stmt = stmt.where(AuditLog.created_at >= date_from)
        if date_to is not None:
            stmt = stmt.where(AuditLog.created_at <= date_to)
        return self.paginate(stmt, skip, limit)

    def actions(self) -> list[str]:
        return list(self.db.scalars(select(AuditLog.action).distinct().order_by(AuditLog.action)))


class LoginAttemptRepository(BaseRepository[LoginAttempt]):
    model = LoginAttempt

    def count_failures(self, since: datetime, *, identifier: str | None = None, ip: str | None = None) -> int:
        stmt = select(func.count()).select_from(LoginAttempt).where(
            LoginAttempt.success.is_(False), LoginAttempt.created_at >= since
        )
        if identifier is not None:
            stmt = stmt.where(LoginAttempt.identifier == identifier)
        if ip is not None:
            stmt = stmt.where(LoginAttempt.ip == ip)
        return self.db.scalar(stmt) or 0

    def record(self, identifier: str, ip: str, success: bool, at: datetime) -> None:
        self.db.add(LoginAttempt(identifier=identifier, ip=ip, success=success, created_at=at))
        self.db.commit()

    def clear_failures(self, identifier: str) -> None:
        self.db.execute(delete(LoginAttempt).where(
            LoginAttempt.identifier == identifier, LoginAttempt.success.is_(False)
        ))
        self.db.commit()

    def purge_older_than(self, before: datetime) -> None:
        """Limpieza de filas vencidas: fuera de la ventana ya no cuentan."""
        self.db.execute(delete(LoginAttempt).where(LoginAttempt.created_at < before))
        self.db.commit()
