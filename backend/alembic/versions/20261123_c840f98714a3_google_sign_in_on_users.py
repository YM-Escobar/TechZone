"""Inicio con Google: google_sub y auth_provider en users

Revision ID: c840f98714a3
Revises: 8d78c56a4bcb
Create Date: 2026-11-23 18:01:27.869146

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# Identificador de la nueva migración.
revision: str = 'c840f98714a3'
down_revision: Union[str, Sequence[str], None] = '8d78c56a4bcb'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # batch_alter_table: SQLite (pruebas) no soporta ALTER de restricciones
    with op.batch_alter_table("users") as batch:
        batch.add_column(sa.Column("google_sub", sa.String(length=255), nullable=True))
        batch.add_column(sa.Column(
            "auth_provider",
            sa.Enum("password", "google", name="authprovider", native_enum=False, length=30),
            server_default="password",
            nullable=False,
        ))
        batch.create_unique_constraint("uq_users_google_sub", ["google_sub"])


def downgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.drop_constraint("uq_users_google_sub", type_="unique")
        batch.drop_column("auth_provider")
        batch.drop_column("google_sub")
