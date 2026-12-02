# API de TechZone

- **Producción:** `https://api.techzonecol.co` · documentación interactiva en `/docs` y esquema en `/openapi.json`
- **Local:** `http://localhost:8000`
- **Contrato versionado:** [openapi.json](openapi.json) (63 rutas, exportado de la v2.2.0)

Para regenerar el contrato después de cambiar la API:

```bash
cd backend
python -c "import json; from app.main import app; json.dump(app.openapi(), open('../docs/api/openapi.json','w'), ensure_ascii=False, indent=2)"
```

## Grupos de rutas

| Prefijo | Uso | Autenticación |
|---|---|---|
| `/api/auth` | Registro, ingreso (correo/usuario y Google), refresh, cierre de sesión, verificación de correo y recuperación de contraseña | Pública (con reCAPTCHA donde aplica) |
| `/api/users` | Perfil propio, avatar, contraseña y perfil público | Usuario |
| `/api/products` | Catálogo con búsqueda, filtros y paginación; alta y edición | Lectura pública; escritura administrador |
| `/api/builds` | Configuraciones: crear, listar, editar, clonar, publicar y evaluar compatibilidad | Usuario (públicas sin sesión) |
| `/api/recommendations` | Perfiles y recomendación por presupuesto | Pública |
| `/api/favorites` | Favoritos de productos y builds | Usuario |
| `/api/advisories` | Solicitudes de asesoría y su ciclo de vida | Usuario / asesor |
| `/api/posts`, `/api/comments` | Foro, me gusta y reportes | Lectura pública; escritura usuario |
| `/api/chatbot` | Asistente de preguntas frecuentes | Pública (límite por IP) |
| `/api/admin` | Usuarios, roles, reportes, auditoría y preguntas frecuentes | Administrador |
| `/api/stats/public`, `/health`, `/health/db` | Indicadores y estado | Pública |

## Autenticación

1. `POST /api/auth/login` (o `/api/auth/google`) devuelve `access_token` (JWT, 30 min) y `refresh_token` (7 días).
2. Las rutas protegidas reciben `Authorization: Bearer <access_token>`.
3. `POST /api/auth/refresh` entrega un par nuevo e invalida el refresh anterior.

## Errores

Todas las respuestas de error tienen la forma `{"detail": "<mensaje>"}` (más campos adicionales cuando aplica).

| Código | Significado | Acción del cliente |
|---|---|---|
| 400 | Solicitud inválida (p. ej. reCAPTCHA no superado, token vencido) | Mostrar el mensaje y permitir reintentar |
| 401 | Sin sesión o token inválido (incluye `WWW-Authenticate: Bearer`) | Renovar el token o enviar al login |
| 403 | Sin permiso para la acción (rol insuficiente, acción sobre sí mismo en el panel) | Ocultar la acción |
| 404 | Recurso inexistente o privado | Página de no encontrado |
| 409 | Conflicto (correo o usuario ya registrado) | Mostrar el mensaje |
| 422 | Validación de datos (Pydantic) o regla de negocio (presupuesto insuficiente) | Señalar los campos |
| 429 | Demasiados intentos (inicio de sesión bloqueado, límite del asistente) | Esperar e informar |

## Ejemplos

```http
POST /api/recommendations
Content-Type: application/json

{"perfil": "gaming", "presupuesto_usd": 1200}
```

Respuesta `200`: perfil, presupuesto y hasta 3 `opciones` (`principal`, `economica`, `rendimiento`), cada una con
`items`, `productos`, `total` y `compatibilidad` (todas compatibles y con `total` ≤ presupuesto).

```http
POST /api/recommendations
Content-Type: application/json

{"perfil": "gaming", "presupuesto_usd": 579}
```

Respuesta `422`: `{"detail": "Para Gaming, el ensamble compatible más económico con el catálogo actual cuesta USD 580.", "presupuesto_minimo_usd": 580, "perfil": "gaming"}`.

## Versionamiento

Prefijo único `/api`. Los cambios incompatibles solo se publican en una versión mayor y se anotan en el
[CHANGELOG](../../CHANGELOG.md).
