# Despliegue y operación

## Ambientes

| ID | Ambiente | Dónde | URL |
|---|---|---|---|
| DEP-DEV | Desarrollo | Docker Compose en el equipo de cada integrante | http://localhost:4321 · http://localhost:8000 |
| DEP-PROD | Producción | Vercel + Neon + Supabase Storage + Resend | https://www.techzonecol.co · https://api.techzonecol.co |

## Arquitectura de producción

![Despliegue](../architecture/ARQ-004_despliegue.png)

| Pieza | Servicio | Configuración |
|---|---|---|
| Dominio y DNS | Spaceship | `www` y `api` como CNAME hacia Vercel; registros de Resend (`resend._domainkey`, `send` MX/TXT) y `_dmarc` |
| Sitio | Vercel, proyecto con *Root Directory* `frontend` | Build `pnpm build`, salida `dist/` |
| API | Vercel, proyecto con *Root Directory* `backend` | FastAPI como función Python |
| Base de datos | Neon | PostgreSQL con TLS (`sslmode=require`) |
| Archivos subidos | Supabase Storage | Bucket público `techzone-uploads` vía API S3 |
| Correo | Resend | Remitente `@techzonecol.co` (dominio verificado) |
| Identidad y captcha | Google Cloud y reCAPTCHA | Orígenes y dominios: `www.techzonecol.co`, `techzonecol.co` y `localhost` |

## Variables de entorno de producción

Se cargan en *Settings → Environment Variables* de cada proyecto de Vercel. Nunca en el repositorio.

**API**

| Variable | Valor recomendado en producción |
|---|---|
| `DATABASE_URL` | Cadena de Neon (con `-pooler` si `DB_POOL_MODE=serverless`) |
| `SECRET_KEY` | Clave aleatoria de 64+ caracteres |
| `FRONTEND_URL`, `CORS_ORIGINS` | `https://www.techzonecol.co` |
| `RUN_MIGRATIONS_ON_STARTUP` | `false` (las migraciones se ejecutan aparte) |
| `DB_POOL_MODE` | `serverless` |
| `EMAIL_SEND_MODE` | `sync` |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Clave de Resend · `TechZone <no-reply@techzonecol.co>` |
| `GOOGLE_CLIENT_ID` | ID de cliente OAuth (igual al del sitio) |
| `RECAPTCHA_ENABLED`, `RECAPTCHA_SECRET_KEY` | `true` · secreto de la clave de producción |
| `STORAGE_BACKEND`, `S3_*` | `s3` · endpoint, bucket, claves y URL pública de Supabase |
| `FIRST_ADMIN_*` | Administrador inicial |

**Sitio**

| Variable | Valor recomendado en producción |
|---|---|
| `PUBLIC_API_URL` | `https://api.techzonecol.co` |
| `PUBLIC_SITE_URL` | `https://www.techzonecol.co` |
| `PUBLIC_GOOGLE_CLIENT_ID` | ID de cliente OAuth |
| `PUBLIC_RECAPTCHA_SITE_KEY` | Clave del sitio de reCAPTCHA |

Las variables `PUBLIC_*` se incrustan al construir: después de cambiarlas hay que volver a desplegar el sitio.

## Procedimiento de publicación

1. Integrar a `main` por pull request con el pipeline en verde.
2. Si la versión trae migraciones, aplicarlas desde un equipo con la cadena de producción:
   ```bash
   cd backend
   DATABASE_URL="<cadena de Neon>" python -m app.db.migrate
   ```
3. Si cambió el catálogo o las preguntas frecuentes, ejecutar las semillas (idempotentes):
   ```bash
   DATABASE_URL="<cadena de Neon>" python -m app.db.seed_products
   DATABASE_URL="<cadena de Neon>" python -m app.db.seed_images
   DATABASE_URL="<cadena de Neon>" python -m app.db.seed_faq
   ```
4. Vercel despliega automáticamente `main` en ambos proyectos.
5. Etiquetar la versión: `git tag -a vX.Y.Z -m "TechZone vX.Y.Z" && git push origin vX.Y.Z`, y publicar el Release
   en GitHub con las notas del CHANGELOG.
6. Ejecutar las pruebas de humo y registrar el resultado (DEP-##).

## Pruebas de humo

| ID | Verificación | Esperado |
|---|---|---|
| SMK-01 | `GET https://api.techzonecol.co/health` | 200 `{"status":"ok"}` |
| SMK-02 | `GET /health/db` | 200 `{"database":"ok"}` |
| SMK-03 | `GET /api/stats/public` | 154 productos, 7 categorías, 18 reglas |
| SMK-04 | `GET /api/products?category=cpu&brand=AMD&min_price=150&max_price=400` | Solo CPU AMD en el rango |
| SMK-05 | `POST /api/recommendations` con `{"perfil":"gaming","presupuesto_usd":1200}` | Opciones compatibles con total ≤ 1200 |
| SMK-06 | `POST /api/chatbot/ask` con `{"mensaje":"¿Qué es TechZone?"}` | Respuesta de tipo `faq` (no `fallback`) |
| SMK-07 | Abrir `/builder` sin sesión | Redirige a `/login?next=/builder` con aviso |
| SMK-08 | `/login` | Muestra el botón de Google y la casilla reCAPTCHA |
| SMK-09 | `/terminos`, `/privacidad`, `/cookies` | 200 |

### Registro DEP-01 (2026-11-29, versión 2.2.0)

| Prueba | Resultado |
|---|---|
| SMK-01, SMK-02, SMK-03, SMK-04, SMK-05, SMK-07, SMK-08, SMK-09 | Aprobadas |
| SMK-06 | **Fallida**: el asistente responde `fallback` porque la tabla `faq_entries` de producción está vacía. Acción: ejecutar `seed_faq` contra Neon. |

## Respaldo y restauración

- Neon conserva el historial de la base (restauración a un punto en el tiempo dentro de la ventana del plan) y permite
  crear una rama de la base para probar una restauración sin tocar producción.
- Respaldo manual antes de cada migración:
  ```bash
  pg_dump "<cadena de Neon>" --format=custom --file=techzone_AAAAMMDD.dump
  ```
- Restauración en una base vacía:
  ```bash
  pg_restore --no-owner --dbname "<cadena destino>" techzone_AAAAMMDD.dump
  ```
- Los archivos subidos están en Supabase Storage; el catálogo y sus imágenes se reconstruyen con las semillas.

## Reversión

Vercel permite volver a un despliegue anterior desde *Deployments → Promote to Production*. Si la versión incluía una
migración, revertirla con `alembic downgrade -1` antes de promover el despliegue anterior.
