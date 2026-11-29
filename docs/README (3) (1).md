# ADR-005: Sitio estático con Astro separado de la API

- **Estado:** Aceptado (2026-10-16)
- **Contexto:** se busca buen rendimiento, SEO básico y despliegue sencillo del frontend.
- **Opciones:** 1) plantillas renderizadas por FastAPI; 2) SPA con React; 3) sitio estático Astro con scripts por página.
- **Decisión:** Astro 7 con TypeScript y Tailwind 4, generado como archivos estáticos que llaman a la API por HTTPS.
- **Consecuencias:** el sitio se sirve desde CDN; las páginas privadas se protegen en el cliente (`requireUser`) y la
  autorización real la hace la API.
- **Trazabilidad:** DIA-002, `frontend/`.
