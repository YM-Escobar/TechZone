"""Verificación de reCAPTCHA v2 («No soy un robot») contra el endpoint siteverify de Google.

Se desactiva con RECAPTCHA_ENABLED=false (pruebas y desarrollo sin claves). En desarrollo se pueden usar
las claves de prueba públicas de Google, que siempre aprueban y muestran un aviso en el widget.
"""
import logging

import httpx

from app.core.config import settings
from app.core.exceptions import BadRequestError
from app.core.request_context import current_ip

logger = logging.getLogger("techzone.recaptcha")

SITEVERIFY_URL = "https://www.google.com/recaptcha/api/siteverify"
FAILED_MESSAGE = "No pudimos verificar que no eres un robot. Inténtalo de nuevo."


def _siteverify(token: str, ip: str | None) -> dict:
    data = {"secret": settings.RECAPTCHA_SECRET_KEY, "response": token}
    if ip:
        data["remoteip"] = ip
    response = httpx.post(SITEVERIFY_URL, data=data, timeout=5.0)
    response.raise_for_status()
    return response.json()


def verify_recaptcha(token: str | None) -> None:
    """Lanza BadRequestError (400) si el token falta o Google no lo aprueba."""
    if not settings.RECAPTCHA_ENABLED:
        return
    if not token:
        raise BadRequestError(FAILED_MESSAGE)
    try:
        result = _siteverify(token, current_ip())
    except (httpx.HTTPError, ValueError):
        logger.exception("No se pudo contactar a reCAPTCHA")
        raise BadRequestError(FAILED_MESSAGE)
    if not result.get("success"):
        logger.info("reCAPTCHA rechazado: %s", result.get("error-codes"))
        raise BadRequestError(FAILED_MESSAGE)
