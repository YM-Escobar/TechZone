# ADR-009: Despliegue en Vercel con servicios administrados

- **Estado:** Aceptado (2026-11-28)
- **Contexto:** se necesita publicar el sitio y la API sin costo y con dominio propio; Vercel no tiene disco persistente.
- **Opciones:** 1) VPS con Docker; 2) Render u otro PaaS para la API; 3) Vercel para el sitio y la API, con Neon,
  Supabase Storage y Resend.
- **Decisión:** opción 3. Sitio en `www.techzonecol.co` y API en `api.techzonecol.co` (dominio en Spaceship). Los
  archivos subidos van a Supabase Storage (`STORAGE_BACKEND=s3`), el correo sale por Resend con el dominio verificado
  y las migraciones se ejecutan aparte con `python -m app.db.migrate`.
- **Consecuencias:** sin servidores que mantener y con HTTPS automático; la API corre como función con arranque en frío.
  El entorno local sigue usando Docker Compose sin cambios.
- **Trazabilidad:** DIA-005, docs/operations/despliegue.md.
