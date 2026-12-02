# ADR-003: JWT de corta duración con refresh token rotativo

- **Estado:** Aceptado (2026-10-16)
- **Contexto:** el sitio es estático y consume la API desde el navegador; la sesión debe poder revocarse.
- **Opciones:** 1) sesiones en servidor con cookie; 2) JWT de larga duración; 3) access token JWT de 30 minutos y
  refresh token opaco de 7 días guardado como hash y rotado en cada uso.
- **Decisión:** opción 3. «Cerrar sesión» invalida el refresh token; «Cerrar todas las sesiones» y el cambio o
  restablecimiento de contraseña invalidan todos los del usuario.
- **Consecuencias:** API sin estado para las peticiones normales y revocación posible. El cliente (`lib/api.ts`)
  renueva el token automáticamente.
- **Trazabilidad:** HU-002, HU-003, HU-004, HU-006; tabla `auth_tokens`; SEQ-001.
