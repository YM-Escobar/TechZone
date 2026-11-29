# Changelog

Todos los cambios relevantes de TechZone se registran en este archivo.
El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto usa
[versionado semántico](https://semver.org/lang/es/).

## [Sin publicar]

## [2.2.0] - 2026-11-29

Correcciones tras la revisión del equipo (PR #14) y primer despliegue en producción.

### Added
- Botón «Ver detalles» con volteo en las tarjetas de builds (precio total, compatibilidad, perfil y fecha).
- Vista ampliada de la foto de perfil e iniciales cuando la imagen no carga.
- Botones separados para Guardar y Compartir en el Builder, con enlace directo a «Mis configuraciones».
- Imagen propia para cada componente del catálogo (140 oficiales del fabricante y 14 ilustraciones propias).
- Despliegue en Vercel: sitio en `www.techzonecol.co` y API en `api.techzonecol.co`.

### Changed
- El Builder exige iniciar sesión y regresa a él después del login.
- El visor 3D se adapta a pantallas táctiles y pequeñas.
- Espaciados unificados en la landing y efecto de aparición al hacer scroll.
- Los archivos subidos se guardan en Supabase Storage en producción.
- El correo se envía desde el dominio propio `techzonecol.co`.

### Fixed
- Las refrigeraciones ya incluyen su capacidad térmica; el Builder explica qué dato falta cuando no puede verificar
  una regla y no muestra «100 % compatible» si el estado es «requiere revisión».
- Rutas del foro alineadas entre la API y el sitio.
- Demo del diagnóstico interactivo restaurada en la landing.

### Security
- Se retiró una clave de reCAPTCHA del archivo de ejemplo del frontend.

## [2.1.0] - 2026-11-28

Plataforma completa (PR #11) y rediseño de la landing (PR #13).

### Added
- Inicio de sesión con Google y verificación reCAPTCHA v2 en registro, ingreso y recuperación.
- Términos, política de datos personales, cookies y consentimiento en el registro.
- Motor de recomendación por perfil y presupuesto, panel «Armar por mí» y página de recomendador.
- Visor 3D del PC Builder.
- Mis configuraciones, favoritos y preferencias, asesorías y foro de la comunidad.
- Panel de administración completo, con auditoría y gestión de preguntas frecuentes.
- Asistente de preguntas frecuentes sin IA.
- Logo oficial y sus variantes en todo el sitio.

### Changed
- Landing rediseñada.
- La API admite despliegue serverless (`DB_POOL_MODE`, `EMAIL_SEND_MODE`, `RUN_MIGRATIONS_ON_STARTUP`,
  almacenamiento S3).

### Security
- Contraseñas seguras obligatorias, bloqueo por intentos fallidos y registro de auditoría.
- Dependencias del backend con versiones fijas.

## [2.0.0] - 2026-11-21

Reescritura completa: API FastAPI, sitio Astro y PostgreSQL.

### Added
- API en capas con FastAPI, SQLAlchemy 2, Alembic y pruebas con pytest; entorno Docker Compose.
- Registro, inicio de sesión con JWT, verificación de correo y recuperación de contraseña con Resend.
- Catálogo de 154 productos con enlace de compra externo.
- Elegibilidad de productos para el Builder y motor de compatibilidad con 18 reglas.
- PC Builder con categorías, total, diagnóstico y guardado de ensambles.
- Login, registro, perfil, panel de administración y página de estado del servicio.

## [1.0.0] - 2026-08-18

Primera versión (Flask), reemplazada por la v2. No está en este repositorio.

[Sin publicar]: https://github.com/YM-Escobar/TechZone/compare/v2.2.0...HEAD
[2.2.0]: https://github.com/YM-Escobar/TechZone/compare/v2.1.0...v2.2.0
[2.1.0]: https://github.com/YM-Escobar/TechZone/compare/v2.0.0...v2.1.0
[2.0.0]: https://github.com/YM-Escobar/TechZone/releases/tag/v2.0.0
