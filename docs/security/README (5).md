# Seguridad

## Amenazas y controles

| ID | Amenaza | Controles implementados | Evidencia |
|---|---|---|---|
| SEC-001 | Adivinación de contraseñas y relleno de credenciales | Bloqueo tras 5 fallos por cuenta y 20 por IP en 15 min (429, mismo mensaje exista o no la cuenta); reCAPTCHA v2; política de contraseña segura (RN-001); hash Argon2 | `tests/test_security_hardening.py` |
| SEC-002 | Robo o reutilización de sesión | Access token de 30 min; refresh token opaco de 7 días guardado como hash, rotado y revocable; cierre de todas las sesiones; cambio y restablecimiento de contraseña cierran las demás sesiones | `tests/test_auth.py` |
| SEC-003 | Escalada de privilegios | Roles usuario, asesor y administrador validados en la API (`deps.py`); `/api/admin/*` responde 401/403; un administrador no puede cambiar su propio rol, desactivarse ni eliminarse | `tests/test_admin.py` |
| SEC-004 | Enumeración de cuentas | La recuperación de contraseña responde igual exista o no el correo; el bloqueo de login muestra el mismo mensaje para cuentas inexistentes | `tests/test_auth.py`, `tests/test_security_hardening.py` |
| SEC-005 | Archivos maliciosos en subidas | Avatar e imágenes: JPG, PNG, WEBP o GIF validados por contenido, máximo 5 MB; almacenamiento fuera del servidor de la API (Supabase Storage) | `tests/test_profile.py` |
| SEC-006 | Abuso de endpoints públicos y bots | reCAPTCHA en registro, ingreso y recuperación; límite por IP del asistente (`CHATBOT_RATE_LIMIT`) | `tests/test_google_recaptcha.py`, `tests/test_chatbot.py` |
| SEC-007 | Fuga de secretos | `.env` ignorados; secretos en variables de entorno de Vercel; gitleaks y auditoría de dependencias en CI | `.github/workflows/ci.yml` |
| SEC-008 | Acciones sensibles sin trazabilidad | Registro de auditoría (fecha, actor, acción, entidad e IP) consultable solo por administradores | `tests/test_security_hardening.py` |

## Datos personales

Se tratan nombre, correo, usuario, foto y preferencias de hardware según la política publicada en `/privacidad`
(Ley 1581 de 2012). El registro exige aceptar términos y política; la versión aceptada queda en `users.terms_version`.
El usuario puede editar su perfil y eliminar su cuenta.

## Pendientes conocidos

- Cabeceras de seguridad adicionales en Vercel (`Content-Security-Policy`, `X-Frame-Options`, `Referrer-Policy`).
- 4 vulnerabilidades altas en `undici`, dependencia transitiva de Astro usada solo al construir el sitio; se resuelven
  al actualizar Astro. El pipeline bloquea únicamente vulnerabilidades críticas.
