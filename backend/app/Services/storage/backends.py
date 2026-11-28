"""Implementaciones del almacenamiento de archivos subidos (avatares e imágenes que sube el admin).

- local: disco del servidor (UPLOAD_DIR), servido por la API en /uploads. Por defecto en desarrollo y Docker.
- s3: cualquier servicio compatible con S3 (Cloudflare R2, Supabase Storage, AWS S3); devuelve URLs absolutas.
- memory: en memoria, solo para pruebas (sin red ni disco).
Las imágenes del catálogo semilla no pasan por aquí: son estáticas del frontend.
"""
from __future__ import annotations

from pathlib import Path
from typing import Protocol

UPLOAD_URL_PREFIX = "/uploads"


class StorageBackend(Protocol):
    def save(self, key: str, content: bytes, content_type: str) -> str:
        """Guarda el objeto y devuelve la URL pública con la que se sirve."""

    def delete(self, url: str) -> None:
        """Borra el objeto si la URL pertenece a este backend; ignora las demás."""


class LocalStorage:
    def __init__(self, root: Path):
        self.root = root

    def save(self, key: str, content: bytes, content_type: str) -> str:
        path = self.root / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)
        return f"{UPLOAD_URL_PREFIX}/{key}"

    def delete(self, url: str) -> None:
        if not url.startswith(f"{UPLOAD_URL_PREFIX}/"):
            return
        root = self.root.resolve()
        path = (root / url.removeprefix(f"{UPLOAD_URL_PREFIX}/")).resolve()
        if path.is_relative_to(root) and path.is_file():
            path.unlink()


class S3Storage:
    def __init__(self, bucket: str, public_base_url: str, endpoint_url: str | None, access_key: str, secret_key: str,
                 client=None):
        self.bucket = bucket
        self.public_base_url = public_base_url.rstrip("/")
        if client is None:
            import boto3  # import diferido: solo se necesita con STORAGE_BACKEND=s3

            client = boto3.client(
                "s3",
                endpoint_url=endpoint_url or None,
                aws_access_key_id=access_key,
                aws_secret_access_key=secret_key,
                region_name="auto",
            )
        self.client = client

    def save(self, key: str, content: bytes, content_type: str) -> str:
        self.client.put_object(
            Bucket=self.bucket, Key=key, Body=content, ContentType=content_type,
            CacheControl="public, max-age=31536000, immutable",
        )
        return f"{self.public_base_url}/{key}"

    def delete(self, url: str) -> None:
        prefix = f"{self.public_base_url}/"
        if url.startswith(prefix):
            self.client.delete_object(Bucket=self.bucket, Key=url.removeprefix(prefix))


class MemoryStorage:
    """Backend falso para pruebas: guarda los objetos en un diccionario."""

    def __init__(self, base_url: str = "https://cdn.prueba.local"):
        self.base_url = base_url
        self.objects: dict[str, tuple[bytes, str]] = {}

    def save(self, key: str, content: bytes, content_type: str) -> str:
        self.objects[key] = (content, content_type)
        return f"{self.base_url}/{key}"

    def delete(self, url: str) -> None:
        self.objects.pop(url.removeprefix(f"{self.base_url}/"), None)
