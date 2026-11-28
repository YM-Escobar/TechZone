
import logging
import os
import sys
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app.api.router import api_router
from app.core.config import settings
from app.core.exceptions import AppError
from app.core.request_context import RequestContextMiddleware
from app.db.session import engine
from app.Services.storage import UPLOAD_URL_PREFIX, upload_root

# Logs solo a stdout (los recogen Docker, Vercel o el hosting)
logging.basicConfig(level=logging.INFO, stream=sys.stdout)

# Vercel utiliza un sistema de archivos de solo lectura.
IS_VERCEL = os.getenv("VERCEL") == "1"


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Las migraciones van al arrancar solo si se solicitan.
    if settings.RUN_MIGRATIONS_ON_STARTUP:
        from app.db.migrate import migrate

        migrate()

    # El almacenamiento local solo se inicializa fuera de Vercel.
    if settings.STORAGE_BACKEND == "local" and not IS_VERCEL:
        upload_root().mkdir(parents=True, exist_ok=True)

    yield


app = FastAPI(title=settings.PROJECT_NAME, version="0.2.0", lifespan=lifespan)

app.add_middleware(RequestContextMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(AppError)
async def app_error_handler(_: Request, exc: AppError) -> JSONResponse:
    headers = {"WWW-Authenticate": "Bearer"} if exc.status_code == 401 else None
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail, **exc.extra},
        headers=headers,
    )


app.include_router(api_router, prefix=settings.API_PREFIX)

# Los archivos locales solo se sirven fuera de Vercel.
# En Vercel se deberá integrar almacenamiento remoto (S3/Supabase Storage).
if settings.STORAGE_BACKEND == "local" and not IS_VERCEL:
    app.mount(
        UPLOAD_URL_PREFIX,
        StaticFiles(directory=upload_root(), check_dir=False),
        name="uploads",
    )


@app.get("/health", tags=["health"])
def health():
    """Liviano y sin efectos: no consulta la base."""
    return {"status": "ok"}


@app.get("/health/db", tags=["health"])
def health_db():
    """SELECT 1 con timeout corto para comprobar la conexión a la base."""
    try:
        with engine.connect() as connection:
            if connection.dialect.name == "postgresql":
                connection.execute(text("SET LOCAL statement_timeout = 3000"))
            connection.execute(text("SELECT 1"))
    except Exception:
        logging.getLogger("techzone.health").exception(
            "La base de datos no responde"
        )
        return JSONResponse(
            status_code=503,
            content={"status": "error", "database": "unreachable"},
        )

    return {"status": "ok", "database": "ok"}
