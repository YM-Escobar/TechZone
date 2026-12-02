# ADR-004: Motor de compatibilidad por reglas

- **Estado:** Aceptado (2026-11-09)
- **Contexto:** el valor principal del producto es evitar compras incompatibles; el resultado debe ser explicable.
- **Opciones:** 1) tabla de combinaciones permitidas; 2) modelo de aprendizaje automático; 3) reglas declarativas sobre
  las especificaciones técnicas.
- **Decisión:** 18 reglas agrupadas por componente (`Services/compatibility/rules`). Cada regla devuelve compatible,
  advertencia, incompatible o indeterminada con su mensaje; el estado global se deriva de las reglas.
- **Consecuencias:** cada regla se prueba por separado; un producto sin los datos técnicos necesarios no es elegible
  para el Builder (`is_builder_eligible`) o produce «requiere revisión» explicando qué falta.
- **Trazabilidad:** HU-010, RF del Builder, `backend/tests/compatibility/`.
