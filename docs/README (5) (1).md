@startuml
!include _estilo.iuml
title ÉPICA 1 – Gestión de autenticación (HU-001, HU-002, HU-003)\nTechZone v2.0 · SEQ-001
autonumber "<b>00"
actor "Visitante /\nUsuario" as U
participant "Frontend Astro\n(UI-02, UI-04)" as UI
participant "API FastAPI\n/api/auth" as API
participant "AuthService\n(CMP-AUTH)" as SRV
database "PostgreSQL\n(Neon)" as DB
participant "Resend\n(correo)" as MAIL

== HU-001 Registro de usuario ==
U -> UI : Diligencia correo, usuario, nombre,\ncontraseña y acepta la política de datos
UI -> API : POST /auth/register
API -> SRV : register(datos)
SRV -> DB : ¿Existe correo o usuario?
DB --> SRV : No existe
SRV -> DB : INSERT users (is_verified = false, hash Argon2)
SRV -> DB : INSERT auth_tokens (email_verification, 48 h, hash SHA-256)
API --> UI : 201 Created (UserOut)
SRV ->> MAIL : Enviar enlace /verificar-correo?token=… (en segundo plano)
UI --> U : "Revisa tu correo para verificar la cuenta"
alt Correo o usuario ya registrado
  API --> UI : 409 Conflict
  UI --> U : "Ya existe una cuenta con ese correo"
end
U -> UI : Abre el enlace del correo
UI -> API : POST /auth/verify-email {token}
API -> DB : Marca el token como usado y is_verified = true
API --> UI : 200 OK

== HU-002 Iniciar sesión ==
U -> UI : Correo o usuario + contraseña
UI -> API : POST /auth/login (form OAuth2)
API -> SRV : login(identificador, contraseña)
SRV -> DB : Buscar usuario y contar intentos fallidos (login_attempts)
alt Credenciales válidas y cuenta activa
  SRV -> DB : INSERT auth_tokens (refresh, 7 días) · audit_logs (login)
  API --> UI : 200 {access_token 30 min, refresh_token}
  UI -> UI : Guarda tokens en localStorage
  UI --> U : Redirige al inicio con la sesión
else Credenciales inválidas
  SRV -> DB : INSERT login_attempts
  API --> UI : 401 "Correo/usuario o contraseña incorrectos"
else 5 intentos en 5 min
  API --> UI : 429 "Cuenta bloqueada temporalmente (15 min)"
end

== HU-003 Cerrar sesión ==
U -> UI : Clic en "Salir" (o "Cerrar todas las sesiones")
UI -> API : POST /auth/logout {refresh_token}\n(o POST /auth/logout-all)
API -> DB : Marca refresh token(s) como usados · audit_logs (logout)
API --> UI : 200 "Sesión cerrada"
UI -> UI : Borra tokens del navegador
UI --> U : Redirige al inicio
@enduml
