"""Inicio de sesión con Google (OpenID Connect, flujo de ID token de Google Identity Services)."""
import re
import secrets
from datetime import datetime, timezone

from google.auth.transport import requests as google_requests
from google.oauth2 import id_token
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import AppError, BadRequestError, ForbiddenError
from app.core.security import hash_password
from app.Models.user import AuthProvider, User
from app.Repository.user_repository import UserRepository
from app.Schema.auth_schema import Token
from app.Services.audit import AuditService
from app.Services.auth import AuthService


class TermsRequiredError(AppError):
    """La cuenta es nueva: el usuario debe aceptar términos y privacidad antes de crearla."""

    status_code = 428


TERMS_REQUIRED = "Para crear tu cuenta con Google acepta los Términos y la Política de tratamiento de datos"


def verify_google_credential(credential: str) -> dict:
    """Valida firma, audiencia y vencimiento del ID token. Se reemplaza en las pruebas."""
    return id_token.verify_oauth2_token(credential, google_requests.Request(), settings.GOOGLE_CLIENT_ID)


def _base_username(email: str, name: str | None) -> str:
    source = email.split("@")[0] or (name or "")
    base = re.sub(r"[^A-Za-z0-9_.-]", "", source)[:40]
    return base if len(base) >= 3 else f"user{base}"


class GoogleAuthService:
    def __init__(self, db: Session):
        self.users = UserRepository(db)
        self.auth = AuthService(db)
        self.audit = AuditService(db)

    def login(self, credential: str, accepted_terms: bool = False) -> Token:
        if not settings.GOOGLE_CLIENT_ID:
            raise BadRequestError("El inicio de sesión con Google no está configurado")
        try:
            info = verify_google_credential(credential)
        except ValueError:
            raise BadRequestError("No pudimos validar tu cuenta de Google. Inténtalo de nuevo.")
        if not info.get("email_verified"):
            raise BadRequestError("Tu correo de Google no está verificado")

        sub, email = str(info["sub"]), str(info["email"]).lower()
        user = self.users.get_by_google_sub(sub)
        created = False
        if user is None:
            user = self.users.get_by_email(email)
            if user is not None:
                # Cuenta existente con el mismo correo: se vincula
                user.google_sub = sub
                user.is_verified = True
                user = self.users.save(user)
            else:
                if not accepted_terms:
                    raise TermsRequiredError(TERMS_REQUIRED)
                user = self._create(sub, email, info.get("name"))
                created = True

        if not user.is_active:
            raise ForbiddenError("Tu cuenta está desactivada")
        self.audit.record("login_google", user, "user", user.id, {"created": created})
        return self.auth._issue_session(user)

    def _create(self, sub: str, email: str, name: str | None) -> User:
        base = _base_username(email, name)
        username, n = base, 1
        while self.users.get_by_username(username) is not None:
            n += 1
            username = f"{base[:45]}{n}"
        return self.users.add(User(
            email=email,
            username=username,
            full_name=(name or None) and name[:120],
            # Contraseña inutilizable: nadie conoce este valor aleatorio
            hashed_password=hash_password(secrets.token_urlsafe(48)),
            is_verified=True,
            google_sub=sub,
            auth_provider=AuthProvider.GOOGLE,
            terms_accepted_at=datetime.now(timezone.utc),
            terms_version=settings.TERMS_VERSION,
        ))
