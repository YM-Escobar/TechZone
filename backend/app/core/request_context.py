"""Datos de la petición en curso (IP del cliente) disponibles para la auditoría sin pasarlos por cada service."""
from contextvars import ContextVar

from app.core.config import settings

_client_ip: ContextVar[str | None] = ContextVar("client_ip", default=None)


def current_ip() -> str | None:
    return _client_ip.get()


def _ip_from_scope(scope) -> str | None:
    if settings.TRUST_PROXY_HEADERS:
        for name, value in scope.get("headers", []):
            if name == b"x-forwarded-for":
                return value.decode("latin-1").split(",")[0].strip()[:64] or None
    client = scope.get("client")
    return client[0][:64] if client else None


class RequestContextMiddleware:
    """Middleware ASGI puro: guarda la IP en un ContextVar durante la petición."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        token = _client_ip.set(_ip_from_scope(scope))
        try:
            await self.app(scope, receive, send)
        finally:
            _client_ip.reset(token)
