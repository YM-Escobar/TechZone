# Cómo contribuir a TechZone

## Ramas

| Rama | Uso | Reglas |
|---|---|---|
| `main` | Versión estable, la que está en producción | Protegida: solo entra por pull request con 1 aprobación y el pipeline en verde |
| `feature/<tema>` | Funcionalidad nueva (`feature/recomendador`) | Una necesidad por rama; se integra a `main` por PR |
| `fix/<tema>` | Corrección no urgente | Incluye una prueba que reproduzca el error |
| `hotfix/<tema>` | Corrección urgente en producción | Revisión prioritaria; al integrar se publica una versión de parche |

No se usa rama `dev`: con un equipo de cuatro personas las ramas cortas se integran directo a `main`.
Las versiones se marcan con etiquetas `vX.Y.Z` sobre `main`.

## Commits

Mensajes en español, en imperativo, que digan qué cambia: `Agregar el filtro por marca al catálogo`.
Opcionalmente con un tipo al inicio:

| Tipo | Uso | Ejemplo |
|---|---|---|
| `feat` | Nueva capacidad | `feat(builder): agregar el botón Compartir` |
| `fix` | Corrección | `fix(auth): rechazar tokens vencidos` |
| `docs` | Documentación | `docs(readme): agregar pasos de despliegue` |
| `test` | Pruebas | `test(recomendaciones): cubrir presupuesto mínimo` |
| `refactor` | Cambio interno sin cambio funcional | `refactor(api): centralizar errores` |
| `style` | Formato o estilos visuales | `style(landing): ajustar espaciados` |
| `chore` | Mantenimiento y dependencias | `chore(deps): actualizar el lockfile` |
| `ci` | Pipeline | `ci: agregar auditoría de dependencias` |

## Pull requests

1. Crea la rama desde `main` actualizado.
2. Antes de abrir el PR ejecuta:
   - `cd backend && python -m pytest -q`
   - `cd frontend && pnpm check && pnpm build`
3. Llena la plantilla del PR: resumen, requisito relacionado (RF/HU), pruebas, capturas si cambia la interfaz,
   riesgos y migraciones.
4. Otro integrante revisa y aprueba. Se integra con merge commit y se borra la rama.

## Definición de listo

- Criterios de aceptación de la historia cumplidos.
- Código revisado por otro integrante e integrado.
- Pruebas nuevas o actualizadas y pipeline en verde.
- Documentación afectada actualizada (README, `docs/`, `.env.example`, CHANGELOG).
- Sin secretos ni datos personales en el código, los commits o las capturas.
- Evidencia enlazada en el PR o en `docs/evidence`.

## Migraciones

Todo cambio de modelo lleva su migración Alembic (`alembic revision --autogenerate -m "descripcion"`), revisada a
mano, con `upgrade` y `downgrade`. El pipeline comprueba que aplique sobre una base vacía y que no falten cambios.
