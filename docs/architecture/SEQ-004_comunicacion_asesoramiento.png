@startuml
!include _estilo.iuml
title Diagrama de contexto – TechZone v2.2 (DIA-001)
skinparam rectangle {
  BackgroundColor<<sistema>> #6D28D9
  FontColor<<sistema>> #FFFFFF
  BorderColor<<sistema>> #4C1D95
  BackgroundColor<<externo>> #F3F4F6
}
actor "Visitante" as V
actor "Usuario registrado" as U
actor "Asesor" as AS
actor "Administrador" as A
rectangle "TechZone\nPlataforma web de asesoramiento\npara armar y mejorar computadores" as TZ <<sistema>>
rectangle "Resend\nCorreo transaccional" as M <<externo>>
rectangle "Google\nInicio de sesión y reCAPTCHA" as G <<externo>>
rectangle "Supabase Storage\nArchivos subidos" as S <<externo>>
rectangle "Tiendas de hardware\n(páginas de compra)" as T <<externo>>
V --> TZ : Consulta catálogo, se registra
U --> TZ : Arma configuraciones, pide\nrecomendaciones y asesorías, usa el foro\ny el asistente de preguntas
AS --> TZ : Atiende asesorías
A --> TZ : Gestiona usuarios, catálogo,\nmoderación y auditoría
TZ --> M : Envía verificación, recuperación\ny notificaciones (HTTPS/API)
M --> U : Entrega correos
TZ --> G : Valida token de Google\ny respuesta de reCAPTCHA
TZ --> S : Guarda avatares e\nimágenes subidas
TZ ..> T : Enlace de compra\n(pestaña nueva)
@enduml
