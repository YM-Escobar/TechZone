"""RN-004: bloqueo temporal por intentos fallidos de inicio de sesión.

Se guarda en PostgreSQL (tabla login_attempts) y no en memoria, para que funcione
con varias instancias o en serverless. Ventana fija de LOGIN_LOCK_WINDOW_MINUTES:
- 5 fallos para una misma cuenta (desde cualquier IP) bloquean esa cuenta;
- LOGIN_MAX_FAILURES_PER_IP fallos desde una misma IP (contra cualquier cuenta) bloquean esa IP.
El desbloqueo es automático al salir de la ventana. El mensaje es genérico: no revela si la cuenta existe.
"""
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import TooManyRequestsError
from app.Repository.audit_repository import LoginAttemptRepository

LOCKED_MESSAGE = "Demasiados intentos fallidos. Espera unos minutos e inténtalo de nuevo."


class LoginGuard:
    def __init__(self, db: Session):
        self.attempts = LoginAttemptRepository(db)

    @staticmethod
    def _window_start(now: datetime) -> datetime:
        return now - timedelta(minutes=settings.LOGIN_LOCK_WINDOW_MINUTES)

    def is_locked(self, identifier: str, ip: str) -> bool:
        since = self._window_start(datetime.now(timezone.utc))
        return (
            self.attempts.count_failures(since, identifier=identifier) >= settings.LOGIN_MAX_FAILURES
            or self.attempts.count_failures(since, ip=ip) >= settings.LOGIN_MAX_FAILURES_PER_IP
        )

    def ensure_not_locked(self, identifier: str, ip: str) -> None:
        if self.is_locked(identifier, ip):
            raise TooManyRequestsError(LOCKED_MESSAGE)

    def register_failure(self, identifier: str, ip: str) -> bool:
        """Guarda el fallo y dice si con él la cuenta o la IP quedan bloqueadas."""
        now = datetime.now(timezone.utc)
        self.attempts.purge_older_than(self._window_start(now))
        self.attempts.record(identifier, ip, False, now)
        return self.is_locked(identifier, ip)

    def register_success(self, identifier: str, ip: str) -> None:
        self.attempts.clear_failures(identifier)
