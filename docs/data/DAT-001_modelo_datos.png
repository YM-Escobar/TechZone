# Datos

- [DAT-001_modelo_datos.png](DAT-001_modelo_datos.png): modelo entidad-relación (16 tablas), fuente en `.puml`.
- [diccionario.md](diccionario.md): columnas, tipos, nulidad, claves y referencias, generado de los modelos.

## Datos de ejemplo (semillas)

| Comando | Contenido | Origen |
|---|---|---|
| `python -m app.db.seed_products` | 154 productos en 7 categorías con especificaciones técnicas | `backend/seed/productos/*.json` (fuentes en `control_fuentes.csv`) |
| `python -m app.db.seed_images` | Imagen de cada producto | `frontend/public/img/productos` (control en `seed/imagenes/control_imagenes.csv`) |
| `python -m app.db.seed_faq` | 69 preguntas frecuentes del asistente | `backend/seed/faq/faq.json` |

Las semillas son idempotentes: crean lo que falta y actualizan lo existente sin duplicar.
