from pydantic import BaseModel, EmailStr, Field

from app.Schema.user_schema import Password


class Token(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class RefreshRequest(BaseModel):
    refresh_token: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr
    recaptcha_token: str | None = None


class GoogleLoginRequest(BaseModel):
    # ID token (JWT) que entrega Google Identity Services
    credential: str = Field(min_length=10)
    # Solo se exige al crear una cuenta nueva (respuesta 428 si falta)
    accepted_terms: bool = False


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: Password


class VerifyEmailRequest(BaseModel):
    token: str
