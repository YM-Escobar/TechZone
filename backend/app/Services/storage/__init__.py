"""Almacenamiento de archivos subidos con backend intercambiable (STORAGE_BACKEND=local|s3).

Conserva la API que usan los services: save_image, delete_image, upload_root y max_upload_bytes.
Se valida la firma de bytes, el tamaño máximo y se usan nombres UUID en ambos backends.
"""
import uuid
from functools import lru_cache
from pathlib import Path

from app.core.config import settings
from app.core.exceptions import BadRequestError
from app.Services.storage.backends import (
    UPLOAD_URL_PREFIX,
    LocalStorage,
    MemoryStorage,
    S3Storage,
    StorageBackend,
)

__all__ = [
    "UPLOAD_URL_PREFIX", "LocalStorage", "MemoryStorage", "S3Storage", "StorageBackend",
    "delete_image", "get_backend", "max_upload_bytes", "save_image", "set_backend", "upload_root",
]

# Firma de bytes iniciales de cada formato permitido, para no confiar en la extensión
IMAGE_SIGNATURES: list[tuple[bytes, str, str]] = [
    (b"\xff\xd8\xff", ".jpg", "image/jpeg"),
    (b"\x89PNG\r\n\x1a\n", ".png", "image/png"),
    (b"GIF87a", ".gif", "image/gif"),
    (b"GIF89a", ".gif", "image/gif"),
]

_override: StorageBackend | None = None


def upload_root() -> Path:
    return Path(settings.UPLOAD_DIR).resolve()


def max_upload_bytes() -> int:
    return settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024


@lru_cache(maxsize=1)
def _configured_backend(kind: str) -> StorageBackend:
    if kind == "s3":
        return S3Storage(
            bucket=settings.S3_BUCKET,
            public_base_url=settings.S3_PUBLIC_BASE_URL,
            endpoint_url=settings.S3_ENDPOINT_URL,
            access_key=settings.S3_ACCESS_KEY_ID,
            secret_key=settings.S3_SECRET_ACCESS_KEY,
        )
    return LocalStorage(upload_root())


def get_backend() -> StorageBackend:
    return _override or _configured_backend(settings.STORAGE_BACKEND)


def set_backend(backend: StorageBackend | None) -> None:
    """Reemplaza el backend (pruebas). None vuelve al configurado."""
    global _override
    _override = backend


def detect_image(content: bytes) -> tuple[str, str] | None:
    if content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return ".webp", "image/webp"
    for signature, extension, mime in IMAGE_SIGNATURES:
        if content.startswith(signature):
            return extension, mime
    return None


def save_image(content: bytes, folder: str) -> str:
    """Guarda la imagen y devuelve su URL (relativa /uploads/... en local, absoluta en S3)."""
    if not content:
        raise BadRequestError("El archivo está vacío")
    if len(content) > max_upload_bytes():
        raise BadRequestError(f"La imagen supera el máximo de {settings.MAX_UPLOAD_SIZE_MB} MB")
    detected = detect_image(content)
    if detected is None:
        raise BadRequestError("Formato no permitido. Usa JPG, PNG, WEBP o GIF")
    extension, mime = detected
    return get_backend().save(f"{folder}/{uuid.uuid4().hex}{extension}", content, mime)


def delete_image(url: str | None) -> None:
    """Borra un archivo subido antes del backend que lo guardó; ignora URLs externas o ya borradas."""
    if url:
        get_backend().delete(url)
