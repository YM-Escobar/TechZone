# Documentación técnica de TechZone

Documentación viva del código. Se actualiza en el mismo pull request que cambia el comportamiento que describe.
Los documentos formales del proyecto (formulación, requisitos, diseño, calidad, manuales y cierre) están en la
carpeta compartida del equipo, versión 2.x.

| Carpeta | Contenido |
|---|---|
| [adr/](adr/README.md) | Decisiones de arquitectura (ADR-001 a ADR-009) |
| [architecture/](architecture/README.md) | Contexto, contenedores, componentes, despliegue, secuencias, casos de uso y mapa del sitio (PlantUML + PNG) |
| [api/](api/README.md) | Contrato OpenAPI, autenticación, errores y ejemplos |
| [data/](data/README.md) | Modelo de datos y diccionario |
| [security/](security/README.md) | Amenazas y controles |
| [testing/](testing/README.md) | Estrategia, comandos y resultados de pruebas |
| [operations/](operations/despliegue.md) | Despliegue, variables de producción, pruebas de humo, respaldo y restauración |
| [evidence/](evidence/README.md) | Índice de evidencias EV-### |

Los diagramas se editan en `.puml` y se regeneran con
`java -jar plantuml.jar -tpng -charset UTF-8 docs/architecture/*.puml docs/data/*.puml`.
