# ADR-006: Recomendador determinista por búsqueda en haz

- **Estado:** Aceptado (2026-11-23)
- **Contexto:** el usuario indica uso y presupuesto en USD y espera ensambles compatibles que no superen el presupuesto.
- **Opciones:** 1) ensambles predefinidos por rango; 2) modelo de IA; 3) búsqueda en haz sobre el catálogo con pesos
  por perfil y validación con el motor de compatibilidad.
- **Decisión:** opción 3 (`Services/recommendations`), con ancho de haz configurable (`RECOMMENDER_BEAM_WIDTH`).
  Devuelve hasta 3 opciones (recomendada, económica y rendimiento), todas compatibles y dentro del presupuesto;
  si no alcanza, informa el mínimo viable del perfil.
- **Consecuencias:** resultados reproducibles y explicables; una prueba exhaustiva recorre perfiles × presupuestos.
- **Trazabilidad:** HU-010, RN-008, `backend/tests/test_recommendations.py`.
