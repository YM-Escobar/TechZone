# ADR-001: Monolito modular en capas

- **Estado:** Aceptado (2026-10-16)
- **Contexto:** equipo de cuatro aprendices, un semestre y un solo producto. Se necesita separar responsabilidades
  sin la complejidad operativa de varios servicios.
- **Opciones:** 1) microservicios; 2) monolito sin capas; 3) monolito modular con rutas, servicios, repositorios y modelos.
- **Decisión:** opción 3. Una sola API FastAPI con módulos por dominio (auth, catálogo, builds, compatibilidad,
  recomendación, asesorías, comunidad, asistente, administración).
- **Consecuencias:** un despliegue y una base de datos; pruebas de servicio sin HTTP. Si un módulo crece mucho puede
  extraerse después, porque las dependencias entre capas están definidas.
- **Trazabilidad:** RNF de mantenibilidad, DIA-002, DIA-003.
