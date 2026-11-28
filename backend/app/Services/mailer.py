
import html
import logging
import re
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as FutureTimeout
from typing import TYPE_CHECKING

import resend
from fastapi import BackgroundTasks

from app.core.config import settings

if TYPE_CHECKING:
    from app.Models.advisory import AdvisoryRequest
    from app.Models.user import User

logger = logging.getLogger("techzone.mailer")
# Hilos para el modo sync (permite cortar por timeout sin bloquear la respuesta indefinidamente)
_executor = ThreadPoolExecutor(max_workers=4, thread_name_prefix="mailer")


def email_logo_url() -> str:
    return settings.EMAIL_LOGO_URL or f"{settings.frontend_base}/brand/logo-email.png"


def render_html(subject: str, body: str) -> str:
    """Versión HTML del correo: logo arriba y el mismo texto, con los enlaces clicables."""
    paragraphs = []
    for block in body.strip().split("\n\n"):
        text = html.escape(block).replace("\n", "<br>")
        text = re.sub(r"(https?://[^\s<]+)", r'<a href="\1" style="color:#8b5cf6">\1</a>', text)
        paragraphs.append(f'<p style="margin:0 0 16px;line-height:1.55">{text}</p>')
    return (
        '<!doctype html><html lang="es"><body style="margin:0;background:#f5f5f7;font-family:Arial,sans-serif;color:#111">'
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">'
        '<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #d4d4dc">'
        f'<tr><td style="background:#0a0a0a;padding:16px 24px"><img src="{html.escape(email_logo_url())}" width="240" height="60" '
        'alt="TechZone" style="display:block;border:0"></td></tr>'
        f'<tr><td style="padding:24px;font-size:15px"><h1 style="font-size:18px;margin:0 0 16px">{html.escape(subject)}</h1>'
        f'{"".join(paragraphs)}</td></tr>'
        '<tr><td style="padding:16px 24px;border-top:1px solid #d4d4dc;font-size:12px;color:#555">'
        'TechZone es un proyecto académico del SENA. Soporte: techzone.soporte1@gmail.com</td></tr>'
        '</table></td></tr></table></body></html>'
    )


def send_email(to: str, subject: str, body: str) -> None:
    if not settings.RESEND_API_KEY:
        logger.warning(
            "Resend no configurado. Correo para %s | %s",
            to,
            subject,
        )
        return

    try:
        resend.api_key = settings.RESEND_API_KEY

        params = {
            "from": settings.RESEND_FROM_EMAIL,
            "to": [to],
            "subject": subject,
            "text": body,
            "html": render_html(subject, body),
        }

        response = resend.Emails.send(params)

        logger.info(
            "Correo enviado correctamente a %s. ID: %s",
            to,
            response.get("id") if isinstance(response, dict) else response,
        )

    except Exception:
        logger.exception("No se pudo enviar el correo a %s", to)


def _dispatch(
    background_tasks: BackgroundTasks | None,
    to: str,
    subject: str,
    body: str,
) -> None:
    """background: después de responder (BackgroundTasks). sync: antes de responder, con timeout.

    En ambos modos un fallo de Resend solo queda en el log: la operación principal no falla (CP-029).
    """
    if settings.EMAIL_SEND_MODE == "background" and background_tasks is not None:
        background_tasks.add_task(_safe_send, to, subject, body)
        return
    future = _executor.submit(_safe_send, to, subject, body)
    try:
        future.result(timeout=settings.EMAIL_SYNC_TIMEOUT_SECONDS)
    except FutureTimeout:
        logger.error("El envío del correo a %s superó %s s; se continúa sin esperar", to, settings.EMAIL_SYNC_TIMEOUT_SECONDS)


def _safe_send(to: str, subject: str, body: str) -> None:
    try:
        send_email(to, subject, body)
    except Exception:
        logger.exception("No se pudo enviar el correo a %s", to)


def send_verification_email(
    background_tasks: BackgroundTasks | None,
    user: "User",
    token: str,
) -> None:
    link = f"{settings.frontend_base}/verificar-correo?token={token}"

    _dispatch(
        background_tasks,
        user.email,
        "¡Bienvenido a TechZone! Confirma tu correo",
        f"Hola {user.full_name or user.username},\n\n"
        "Tu cuenta en TechZone fue creada. "
        "Para confirmar tu correo entra a este enlace:\n"
        f"{link}\n\n"
        f"El enlace vence en "
        f"{settings.EMAIL_VERIFICATION_TOKEN_EXPIRE_HOURS} horas.\n\n"
        "El equipo de TechZone",
    )


def send_password_reset_email(
    background_tasks: BackgroundTasks | None,
    user: "User",
    token: str,
) -> None:
    link = f"{settings.frontend_base}/reset-password?token={token}"

    _dispatch(
        background_tasks,
        user.email,
        "Recupera tu contraseña de TechZone",
        f"Hola {user.full_name or user.username},\n\n"
        f"Para crear una nueva contraseña entra a este enlace:\n{link}\n\n"
        f"El enlace vence en "
        f"{settings.PASSWORD_RESET_TOKEN_EXPIRE_MINUTES} minutos. "
        "Si no lo solicitaste, ignora este correo.\n\n"
        "El equipo de TechZone",
    )


def send_advisory_completed_email(
    background_tasks: BackgroundTasks | None,
    advisory: "AdvisoryRequest",
) -> None:
    user = advisory.user

    _dispatch(
        background_tasks,
        user.email,
        "Tu asesoría personalizada está lista",
        f"Hola {user.full_name or user.username},\n\n"
        f"Un asesor respondió tu solicitud "
        f"\"{advisory.title}\". "
        f"Puedes ver la recomendación en "
        f"{settings.frontend_base}/asesorias/{advisory.id}\n\n"
        "El equipo de TechZone",
    )
