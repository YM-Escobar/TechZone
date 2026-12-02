# Pruebas

## Estrategia

| Nivel | Herramienta | Alcance | Comando |
|---|---|---|---|
| Unitarias | pytest | Reglas de compatibilidad, elegibilidad, recomendador, asistente, validaciones | `python -m pytest -q tests/compatibility` |
| Integración | pytest + TestClient + base temporal | Endpoints con base SQLite temporal (o PostgreSQL con `TEST_DATABASE_URL`) | `python -m pytest -q` |
| Migraciones | Alembic + PostgreSQL 16 | Aplicar desde cero, sin cambios pendientes y reversibles | job `migraciones` del CI |
| Estática del sitio | astro check (TypeScript) | Tipos y plantillas de las 30 páginas | `pnpm check` |
| Extremo a extremo | Playwright | Builder con sesión; guardar y compartir (escritorio y móvil) | `pnpm e2e` |
| Humo en producción | Peticiones HTTP | Disponibilidad y funciones públicas tras cada despliegue | ver [operations](../operations/despliegue.md) |

## Resultados de la versión 2.2.0 (2026-11-29)

| Control | Resultado |
|---|---|
| pytest con SQLite | 558 aprobadas, 0 fallidas |
| pytest con PostgreSQL 16 | 558 aprobadas, 0 fallidas |
| `alembic upgrade head` → `alembic check` → `downgrade base` → `upgrade head` | Sin cambios pendientes; reversible |
| Semillas sobre base vacía | 154 productos, 154 imágenes, 69 preguntas frecuentes |
| `pnpm check` | 0 errores, 0 advertencias (105 archivos) |
| `pnpm build` | 30 páginas generadas |
| `pip-audit` (API) | Sin vulnerabilidades conocidas |
| `pnpm audit` (sitio) | 0 críticas; 4 altas en `undici` (solo de construcción) |

## Distribución de las pruebas del backend

33 archivos en `backend/tests`: autenticación, Google y reCAPTCHA, consentimiento, perfil, productos y builds,
elegibilidad, compatibilidad (por regla y de ensamble), recomendación (incluida la prueba exhaustiva de perfiles ×
presupuestos), asesorías, comunidad, favoritos y preferencias, asistente, administración, endurecimiento de
seguridad, correo, semillas y configuración de producción.

## Relación con los casos de prueba

Los casos CP-001 a CP-043 del Plan de pruebas se trazan a las pruebas automatizadas en la Matriz Maestra de
Trazabilidad y en el [índice de evidencias](../evidence/README.md).
