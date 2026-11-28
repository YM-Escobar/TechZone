from datetime import datetime
from decimal import Decimal
from typing import Annotated

import re

from pydantic import AfterValidator, BaseModel, EmailStr, Field, StringConstraints, field_validator

from app.Models.user import AuthProvider, UserRole
from app.Schema.common_schema import Money, ORMModel

Username = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=50, pattern=r"^[A-Za-z0-9_.-]+$")]
# RN-001: mínimo 8 caracteres con mayúscula, minúscula, número y símbolo
PASSWORD_RULES: list[tuple[str, str]] = [
    (r"[A-Z]", "una letra mayúscula"),
    (r"[a-z]", "una letra minúscula"),
    (r"\d", "un número"),
    (r"[^A-Za-z0-9\s]", "un símbolo"),
]


def check_password_strength(value: str) -> str:
    missing = [label for pattern, label in PASSWORD_RULES if not re.search(pattern, value)]
    if missing:
        raise ValueError("La contraseña debe incluir " + ", ".join(missing))
    return value


Password = Annotated[str, StringConstraints(min_length=8, max_length=128), AfterValidator(check_password_strength)]


class UserCreate(BaseModel):
    email: EmailStr
    username: Username
    full_name: str | None = Field(default=None, max_length=120)
    password: Password


class RegisterRequest(UserCreate):
    """Registro público: exige aceptar los Términos y la Política de datos (Ley 1581 de 2012)."""

    accepted_terms: bool
    # Token del widget reCAPTCHA v2; obligatorio solo si RECAPTCHA_ENABLED=true
    recaptcha_token: str | None = None

    @field_validator("accepted_terms")
    @classmethod
    def must_accept_terms(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Debes aceptar los Términos y la Política de tratamiento de datos")
        return value


class AdminUserCreate(UserCreate):
    role: UserRole = UserRole.USER


class HardwareItem(BaseModel):
    """Pieza que el usuario ya tiene; product_id si está en el catálogo."""

    product_id: int | None = None
    name: str = Field(min_length=1, max_length=150)
    category: str = Field(min_length=2, max_length=30)


class UserUpdate(BaseModel):
    username: Username | None = None
    full_name: str | None = Field(default=None, max_length=120)
    bio: str | None = Field(default=None, max_length=1000)
    avatar_url: str | None = Field(default=None, max_length=500)
    # RF-007: preferencias (opcionales)
    budget_usd: Decimal | None = Field(default=None, ge=0, le=100_000)
    preferred_use: str | None = None
    current_hardware: list[HardwareItem] | None = Field(default=None, max_length=20)

    @field_validator("preferred_use")
    @classmethod
    def known_use(cls, value: str | None) -> str | None:
        from app.Services.recommendations.profiles import PROFILES

        if value is not None and value not in PROFILES:
            raise ValueError(f"Uso desconocido. Opciones: {', '.join(PROFILES)}")
        return value


class AdminUserUpdate(UserUpdate):
    email: EmailStr | None = None
    is_verified: bool | None = None


class PasswordChange(BaseModel):
    current_password: str
    new_password: Password


class PasswordCreate(BaseModel):
    """«Crear contraseña» para cuentas creadas con Google (no pide la actual)."""

    new_password: Password


class RoleUpdate(BaseModel):
    role: UserRole


class StatusUpdate(BaseModel):
    is_active: bool


class UserSummary(ORMModel):
    id: int
    username: str
    full_name: str | None
    avatar_url: str | None


class UserPublic(UserSummary):
    role: UserRole
    bio: str | None
    created_at: datetime


class UserOut(UserPublic):
    email: EmailStr
    is_active: bool
    is_verified: bool
    updated_at: datetime
    terms_accepted_at: datetime | None = None
    terms_version: str | None = None
    auth_provider: AuthProvider = AuthProvider.PASSWORD
    google_linked: bool = False
    has_password: bool = True
    budget_usd: Money | None = None
    preferred_use: str | None = None
    current_hardware: list[HardwareItem] | None = None


class UserStats(BaseModel):
    total: int
    active: int
    inactive: int
    by_role: dict[str, int]


class AdminStats(BaseModel):
    users: UserStats
    products: int
    builds: int
    posts: int
    comments: int
    pending_reports: int
    advisories_by_status: dict[str, int]
