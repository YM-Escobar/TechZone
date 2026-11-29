# Política de seguridad

## Versiones con soporte

| Versión | Soporte |
|---|---|
| 2.2.x | Sí |
| < 2.2 | No |

## Cómo reportar una vulnerabilidad

No abras un issue público. Escribe a **techzone.soporte1@gmail.com** con el asunto `[Seguridad]` e incluye:

- descripción del problema y su impacto;
- pasos para reproducirlo (URL, petición, datos de prueba);
- versión o fecha en que lo observaste.

Confirmamos el recibo en un máximo de 5 días hábiles, evaluamos la severidad y te avisamos cuando esté corregido.
Pedimos no divulgar el hallazgo hasta que exista la corrección.

## Alcance

- Sitio `https://www.techzonecol.co` y API `https://api.techzonecol.co`.
- Código de este repositorio.

Fuera de alcance: ataques de denegación de servicio, ingeniería social y servicios de terceros (Vercel, Neon,
Supabase, Resend, Google).

## Prácticas del proyecto

- Los secretos viven en las variables de entorno de Vercel o en `.env` locales, nunca en el repositorio.
- Contraseñas con Argon2; tokens JWT de 30 minutos con refresh rotativo de 7 días.
- Bloqueo tras 5 intentos fallidos de inicio de sesión en 15 minutos.
- reCAPTCHA v2 en registro, ingreso y recuperación de contraseña.
- Registro de auditoría de acciones sensibles, consultable solo por administradores.
- El pipeline revisa secretos (gitleaks) y vulnerabilidades de dependencias en cada pull request.

Detalle en [docs/security](docs/security/README.md).
