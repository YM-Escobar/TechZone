from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from sqlalchemy.pool import NullPool

from app.core.config import settings


def build_engine_options(url: str, pool_mode: str) -> dict:
    """Opciones del motor según la base y el modo de pool (DB_POOL_MODE)."""
    if url.startswith("sqlite"):
        options: dict = {"connect_args": {"check_same_thread": False}}
        if pool_mode == "serverless":
            options["poolclass"] = NullPool
        return options
    # pool_pre_ping evita errores con conexiones que Neon cierra por inactividad
    options = {"pool_pre_ping": True}
    if pool_mode == "serverless":
        # Cada instancia serverless abre y cierra su conexión; el pooler de Neon (host «-pooler», PgBouncer en
        # modo transacción) reparte las conexiones. Ahí los prepared statements no sirven: se desactivan.
        options["poolclass"] = NullPool
        options["connect_args"] = {"prepare_threshold": None}
    else:
        options["pool_size"] = settings.DB_POOL_SIZE
        options["max_overflow"] = settings.DB_MAX_OVERFLOW
    return options


# Crear el motor no abre conexiones: importar este módulo no tiene efectos en la base
engine = create_engine(settings.DATABASE_URL, **build_engine_options(settings.DATABASE_URL, settings.DB_POOL_MODE))

SessionLocal = sessionmaker(
    autoflush=False,
    bind=engine
)


class Base(DeclarativeBase):
    pass
