"""Aplica las migraciones y crea el administrador inicial (comando aparte del arranque de la API).

Uso (desde backend/):  python -m app.db.migrate
En PostgreSQL toma un bloqueo consultivo (pg_advisory_lock) para que, si varias instancias lo ejecutan a la vez,
solo una migre; las demás esperan y luego ven la base ya al día. En SQLite no hace falta. Es idempotente.
"""
import logging
import sys

from sqlalchemy import text

from app.db.init_db import create_first_admin, run_migrations
from app.db.session import engine

logger = logging.getLogger("techzone.migrate")

# Número arbitrario y fijo que identifica el bloqueo de migraciones de TechZone
MIGRATION_LOCK_ID = 721_2026


def migrate() -> None:
    if engine.dialect.name == "postgresql":
        with engine.connect() as connection:
            connection.execute(text("SELECT pg_advisory_lock(:id)"), {"id": MIGRATION_LOCK_ID})
            try:
                run_migrations()
                create_first_admin()
            finally:
                connection.execute(text("SELECT pg_advisory_unlock(:id)"), {"id": MIGRATION_LOCK_ID})
                connection.commit()
    else:
        run_migrations()
        create_first_admin()


def main() -> int:
    logging.basicConfig(level=logging.INFO, stream=sys.stdout)
    migrate()
    logger.info("Base de datos al día")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
