# Avisos de terceros

TechZone usa software, fuentes, servicios e imágenes de terceros. Cada uno conserva su licencia.

## Dependencias de la API (`backend/requirements.txt`)

| Paquete | Licencia | Nota |
|---|---|---|
| FastAPI, Pydantic, pydantic-settings, SQLAlchemy, Alembic, PyJWT, pwdlib, argon2-cffi, resend | MIT | — |
| Uvicorn, Starlette, httpx, python-dotenv | BSD-3-Clause | — |
| python-multipart, google-auth, boto3 | Apache-2.0 | Se conserva el aviso de licencia de cada paquete |
| email-validator | Unlicense | — |
| psycopg 3 | LGPL-3.0 | Se usa como librería sin modificaciones; puede reemplazarse por otra versión compatible |

## Dependencias del sitio (`frontend/package.json`)

| Paquete | Licencia |
|---|---|
| Astro, Tailwind CSS, three.js, @astrojs/check, Playwright | MIT / Apache-2.0 (Playwright) |
| TypeScript | Apache-2.0 |
| Fuentes Archivo e IBM Plex Mono (@fontsource) | SIL Open Font License 1.1 |

## Servicios externos

| Servicio | Uso | Condiciones |
|---|---|---|
| Google Identity Services | Inicio de sesión con Google | Términos de servicio de Google |
| Google reCAPTCHA v2 | Protección de formularios | Términos y política de privacidad de Google (informado en `/privacidad` y `/cookies`) |
| Resend | Envío de correos | Términos de Resend |
| Supabase Storage, Neon, Vercel | Infraestructura | Términos de cada proveedor |

## Imágenes de productos

`frontend/public/img/productos/` contiene una imagen por componente del catálogo.

- 140 son imágenes oficiales de los fabricantes (AMD, Corsair, MSI, NVIDIA, ASUS, Gigabyte, Kingston, entre otros),
  usadas con fines académicos y no comerciales para identificar el producto.
- 14 son ilustraciones propias del proyecto (CC BY 4.0) para productos sin imagen oficial verificada.

La fuente, la URL de origen, la licencia y la fecha de consulta de cada imagen están en
`backend/seed/imagenes/control_imagenes.csv`. Si un titular de derechos solicita retirar una imagen, se reemplaza por
la ilustración de su categoría.

## Marca

El logo y las variantes de `frontend/public/brand/` son del equipo TechZone.
