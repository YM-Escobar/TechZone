# ADR-002: PostgreSQL administrado en Neon

- **Estado:** Aceptado (2026-10-16)
- **Contexto:** se requiere una base relacional con integridad referencial, sin administrar servidores y con plan gratuito.
- **Opciones:** 1) SQLite; 2) PostgreSQL propio en un VPS; 3) PostgreSQL administrado (Neon).
- **Decisión:** Neon, con conexión TLS. Las pruebas usan SQLite temporal y el pipeline valida las migraciones en PostgreSQL 16.
- **Consecuencias:** respaldos y ramas de base de datos incluidos; límite de recursos del plan gratuito. En serverless
  se usa la cadena con pooler y `DB_POOL_MODE=serverless`.
- **Trazabilidad:** DIA-004, `backend/alembic`, docs/operations.
