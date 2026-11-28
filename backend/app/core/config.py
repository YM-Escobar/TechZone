import json
from typing import Annotated, Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "TechZone API"
    API_PREFIX: str = "/api"

    DATABASE_URL: str

    # JWT
    SECRET_KEY: str
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    PASSWORD_RESET_TOKEN_EXPIRE_MINUTES: int = 30
    EMAIL_VERIFICATION_TOKEN_EXPIRE_HOURS: int = 48

    # Si es True, los usuarios sin correo verificado no pueden publicar, comentar ni pedir asesorías
    REQUIRE_EMAIL_VERIFICATION: bool = False

    # Archivos subidos (avatares e imágenes de productos)
    UPLOAD_DIR: str = "uploads"
    MAX_UPLOAD_SIZE_MB: int = 5

    # Frontend / CORS. Ambos aceptan varios orígenes separados por coma (p. ej. producción y vista previa);
    # los enlaces de los correos usan el primero de FRONTEND_URL.
    FRONTEND_URL: str = "http://localhost:4321"
    CORS_ORIGINS: Annotated[list[str], NoDecode] = ["http://localhost:4321"]

    # Producción (ver DESPLIEGUE en las notas del equipo)
    # Aplicar migraciones y crear el admin al arrancar. En serverless: false y usar `python -m app.db.migrate`.
    RUN_MIGRATIONS_ON_STARTUP: bool = True
    # default: pool de SQLAlchemy; serverless: NullPool + cadena con pooler de Neon (sin prepared statements)
    DB_POOL_MODE: Literal["default", "serverless"] = "default"
    DB_POOL_SIZE: int = 5
    DB_MAX_OVERFLOW: int = 5
    # background: el correo sale después de responder; sync: antes de responder (timeout de 5 s)
    EMAIL_SEND_MODE: Literal["background", "sync"] = "background"
    EMAIL_SYNC_TIMEOUT_SECONDS: float = 5.0
    # Archivos subidos: local (disco, /uploads) o s3 (Cloudflare R2, Supabase Storage, AWS S3)
    STORAGE_BACKEND: Literal["local", "s3"] = "local"
    S3_ENDPOINT_URL: str = ""
    S3_BUCKET: str = ""
    S3_ACCESS_KEY_ID: str = ""
    S3_SECRET_ACCESS_KEY: str = ""
    S3_PUBLIC_BASE_URL: str = ""

    # Administrador inicial: se crea al arrancar si no existe
    FIRST_ADMIN_EMAIL: str | None = None
    FIRST_ADMIN_USERNAME: str = "admin"
    FIRST_ADMIN_PASSWORD: str | None = None

    # Versión vigente de /terminos y /privacidad (debe coincidir con LEGAL_VERSION del frontend)
    TERMS_VERSION: str = "1.0"

    # Inicio de sesión con Google (ID de cliente OAuth de tipo «Aplicación web»)
    GOOGLE_CLIENT_ID: str = ""

    # reCAPTCHA v2 casilla. En pruebas y sin claves: false
    RECAPTCHA_ENABLED: bool = False
    RECAPTCHA_SECRET_KEY: str = ""

    # seed_images: carpeta con las imágenes del catálogo (vacío = ../frontend/public/img/productos)
    SEED_IMAGES_DIR: str = ""

    # Recomendador: ancho del haz de la búsqueda (más ancho = más combinaciones, más lento)
    RECOMMENDER_BEAM_WIDTH: int = 30

    # Asistente de preguntas frecuentes: límite por IP (peticiones por minuto) y umbrales de confianza
    CHATBOT_RATE_LIMIT: int = 30
    CHATBOT_HIGH_THRESHOLD: float = 0.6
    CHATBOT_MEDIUM_THRESHOLD: float = 0.38

    # RN-004: bloqueo por intentos fallidos (ventana fija en minutos)
    LOGIN_MAX_FAILURES: int = 5
    LOGIN_MAX_FAILURES_PER_IP: int = 20
    LOGIN_LOCK_WINDOW_MINUTES: int = 15
    # Usar X-Forwarded-For para la IP del cliente (solo detrás de un proxy de confianza)
    TRUST_PROXY_HEADERS: bool = False

    # RESEND: si no se configura RESEND_API_KEY, los correos solo se escriben en el log
    RESEND_API_KEY: str = ""
    RESEND_FROM_EMAIL: str = "TechZone <no-reply@techzonegroup.com>"
    # Logo PNG de los correos (URL absoluta). Si se deja vacío se usa FRONTEND_URL/brand/logo-email.png
    EMAIL_LOGO_URL: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore"
    )

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def split_origins(cls, value):
        # Acepta JSON (["a","b"]) o una lista separada por comas (a,b)
        if isinstance(value, str):
            text = value.strip()
            if text.startswith("["):
                return json.loads(text)
            return [item.strip() for item in text.split(",") if item.strip()]
        return value

    @property
    def frontend_urls(self) -> list[str]:
        return [url.strip().rstrip("/") for url in self.FRONTEND_URL.split(",") if url.strip()]

    @property
    def frontend_base(self) -> str:
        """Origen principal del frontend (para los enlaces de los correos)."""
        return self.frontend_urls[0] if self.frontend_urls else "http://localhost:4321"

    @field_validator("DATABASE_URL")
    @classmethod
    def use_psycopg_driver(cls, value: str) -> str:
        # Neon entrega URLs "postgresql://", pero el driver instalado es psycopg (v3)
        for prefix in ("postgresql://", "postgres://"):
            if value.startswith(prefix):
                return "postgresql+psycopg://" + value[len(prefix):]
        return value


settings = Settings()
