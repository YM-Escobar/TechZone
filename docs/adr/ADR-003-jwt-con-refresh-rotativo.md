# ADR-008: Inicio de sesión con Google y reCAPTCHA v2

- **Estado:** Aceptado (2026-11-23)
- **Contexto:** el instructor exige un segundo método de inicio de sesión y un captcha. El equipo conserva el login
  propio como método principal.
- **Opciones:** 1) OAuth con redirección; 2) Google Identity Services con token de identidad verificado en la API;
  3) proveedores de identidad de terceros.
- **Decisión:** opción 2. El sitio obtiene la credencial de Google y la API la verifica (`google-auth`) contra
  `GOOGLE_CLIENT_ID`; la cuenta se vincula por correo verificado. reCAPTCHA v2 (casilla) en registro, ingreso y
  recuperación, verificado en la API (`RECAPTCHA_SECRET_KEY`).
- **Consecuencias:** no se maneja el client secret; se informa el uso de servicios de Google en `/privacidad` y `/cookies`.
- **Trazabilidad:** HU-001, HU-002, `backend/tests/test_google_recaptcha.py`.
