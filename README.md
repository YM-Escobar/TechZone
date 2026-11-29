# TechZone

Plataforma web de asesoría para armar un PC con piezas compatibles. Proyecto formativo del programa
Tecnología en Análisis y Desarrollo de Software (ADSO) del SENA, ficha 3223874.

| | |
|---|---|
| **Versión** | 2.2.0 (ver [CHANGELOG](CHANGELOG.md)) |
| **Estado** | En producción |
| **Sitio** | https://www.techzonecol.co |
| **API** | https://api.techzonecol.co (documentación interactiva en `/docs`) |
| **Licencia** | [MIT](LICENSE) |

## Problema y solución

Quien arma un PC por primera vez suele comprar piezas que no son compatibles entre sí (socket, tipo de memoria,
potencia de la fuente, tamaño de la gráfica) y depende de asesorías lentas. TechZone permite elegir componentes en
un **Builder** que valida la compatibilidad con 18 reglas técnicas, propone ensambles según el uso y el presupuesto,
y conecta al usuario con asesores. TechZone no vende: el botón «Ver en tienda» lleva a una tienda externa.

## Características

- Cuenta de usuario: registro con verificación de correo, inicio de sesión con correo/usuario o con Google,
  reCAPTCHA v2, recuperación y cambio de contraseña, bloqueo por intentos fallidos y cierre de todas las sesiones.
- Catálogo de 154 componentes en 7 categorías, con búsqueda, filtros por marca y precio, imágenes oficiales y favoritos.
- PC Builder con diagnóstico de compatibilidad (compatible, con avisos, requiere revisión, incompatible), visor 3D,
  «Armar por mí», guardar, compartir por enlace y clonar configuraciones.
- Recomendador por perfil de uso (gaming, oficina, estudio, diseño 3D, edición de video, programación, streaming, IA)
  y presupuesto en USD; nunca supera el presupuesto y solo propone ensambles compatibles.
- Asesorías: el usuario solicita, el asesor la toma y responde con notas y una configuración propia.
- Comunidad: foro con publicaciones, comentarios, me gusta y reportes.
- Asistente de preguntas frecuentes (sin IA) administrable desde el panel.
- Panel de administración: usuarios, roles, productos, reportes, preguntas frecuentes y auditoría.
- Páginas legales: términos, política de datos personales y cookies, con consentimiento en el registro.

## Tecnologías

| Capa | Tecnología |
|---|---|
| API | Python 3.13, FastAPI, SQLAlchemy 2, Alembic, Pydantic v2, PyJWT, Argon2 (pwdlib), httpx |
| Base de datos | PostgreSQL (Neon en producción; SQLite temporal en pruebas) |
| Frontend | Astro 7, TypeScript, Tailwind CSS 4, three.js (visor 3D) |
| Servicios externos | Resend (correo), Google Identity Services, reCAPTCHA v2, Supabase Storage (archivos subidos) |
| Infraestructura | Docker Compose (local), Vercel (frontend y API), dominio en Spaceship |

Las versiones exactas están en `backend/requirements.txt` y `frontend/pnpm-lock.yaml`.

## Estructura

```text
TechZone/
├── backend/                 API FastAPI
│   ├── app/                 api/endpoints · core · db · Models · Schema · Repository · Services
│   ├── alembic/versions/    migraciones
│   ├── seed/                catálogo, preguntas frecuentes y control de imágenes
│   └── tests/               pruebas con pytest
├── frontend/                sitio Astro
│   ├── src/                 pages · components · layouts · lib · styles
│   ├── public/              logo, imágenes de productos e íconos
│   └── e2e/                 pruebas de extremo a extremo con Playwright
├── docs/                    documentación técnica viva
├── .github/                 CI, plantillas de PR e issues
└── docker-compose.yml       entorno local
```

## Requisitos previos

- Git
- Docker con Compose v2, **o** Python 3.13 y Node.js 22.12+ con pnpm (`corepack enable`)
- Una base PostgreSQL (por ejemplo, un proyecto gratuito en Neon)
- Opcional: claves de Resend, Google OAuth y reCAPTCHA (sin ellas, esas funciones quedan desactivadas)
- Puertos libres: 8000 (API) y 4321 (sitio)

## Instalación y ejecución local

### Con Docker

```bash
git clone https://github.com/YM-Escobar/TechZone.git
cd TechZone
cp backend/.env.example backend/.env      # completa DATABASE_URL y SECRET_KEY
cp frontend/.env.example frontend/.env
docker compose up --build
```

La API aplica las migraciones al arrancar. Para cargar los datos de ejemplo (idempotente):

```bash
docker compose exec backend python -m app.db.seed_products
docker compose exec backend python -m app.db.seed_images
docker compose exec backend python -m app.db.seed_faq
```

- Sitio: http://localhost:4321
- API y documentación: http://localhost:8000/docs

### Sin Docker

```bash
# API
cd backend
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
python -m app.db.migrate
python -m app.db.seed_products && python -m app.db.seed_images && python -m app.db.seed_faq
uvicorn app.main:app --reload

# Sitio (otra terminal)
cd frontend
pnpm install --frozen-lockfile
pnpm dev
```

## Configuración

Todas las variables están documentadas en `backend/.env.example` y `frontend/.env.example`, con valores ficticios.
Las principales:

| Variable | Dónde | Uso |
|---|---|---|
| `DATABASE_URL` | API | Cadena de conexión PostgreSQL |
| `SECRET_KEY` | API | Firma de los tokens JWT |
| `FRONTEND_URL`, `CORS_ORIGINS` | API | Enlaces en correos y orígenes permitidos |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | API | Envío de correos |
| `GOOGLE_CLIENT_ID` / `PUBLIC_GOOGLE_CLIENT_ID` | API / sitio | Inicio de sesión con Google (mismo valor en ambos) |
| `RECAPTCHA_SECRET_KEY` / `PUBLIC_RECAPTCHA_SITE_KEY` | API / sitio | reCAPTCHA v2 |
| `STORAGE_BACKEND` y `S3_*` | API | `local` en desarrollo; `s3` (Supabase Storage) en producción |
| `RUN_MIGRATIONS_ON_STARTUP`, `DB_POOL_MODE`, `EMAIL_SEND_MODE` | API | Ajustes para despliegue serverless |
| `PUBLIC_API_URL`, `PUBLIC_SITE_URL` | sitio | URL de la API y del sitio |

Nunca subas archivos `.env` reales. Ver [SECURITY.md](SECURITY.md).

## Pruebas

```bash
# API: 558 pruebas (unitarias, integración, compatibilidad, recomendación, asistente)
cd backend
python -m pytest -q
python -m pytest -q --cov=app          # cobertura (94 % en la v2.2.0)

# Sitio
cd frontend
pnpm check                             # tipos y plantillas Astro
pnpm build
pnpm e2e                               # requiere la API y `pnpm dev` levantados
```

El pipeline de GitHub Actions (`.github/workflows/ci.yml`) ejecuta estos controles en cada pull request.
Detalle en [docs/testing](docs/testing/README.md).

## Despliegue

| Componente | Servicio | URL |
|---|---|---|
| Sitio (Astro estático) | Vercel | https://www.techzonecol.co |
| API (FastAPI) | Vercel (función Python) | https://api.techzonecol.co |
| Base de datos | Neon (PostgreSQL) | — |
| Archivos subidos | Supabase Storage | — |
| Correo | Resend con el dominio `techzonecol.co` | — |
| Dominio y DNS | Spaceship | — |

Procedimiento completo, variables de producción y pruebas de humo en
[docs/operations/despliegue.md](docs/operations/despliegue.md).

## Documentación

- [docs/](docs/README.md): arquitectura, decisiones (ADR), API, datos, seguridad, pruebas, operación y evidencias.
- Documentos del proyecto (formulación, requisitos, diseño, calidad, manuales y cierre): carpeta compartida del
  equipo, versión 2.x.

## Autores

| Integrante | Rol |
|---|---|
| Yeiner Stainer Moreno Escobar | Líder del proyecto y backend (compatibilidad, Builder) |
| Juan Fernando Martínez Ramírez | Analista, QA y desarrollo full stack |
| Esteban Cardona Soto | Frontend (login, perfil, landing) |
| Brayan Diaz Arrieta | Backend y frontend (correo con Resend, landing, panel) |

Instructor: Juan Carlos Quintero Romero. Reglas de colaboración en [CONTRIBUTING.md](CONTRIBUTING.md).

## Licencia

Código bajo licencia [MIT](LICENSE). Las dependencias, fuentes e imágenes de terceros conservan sus licencias;
ver [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
