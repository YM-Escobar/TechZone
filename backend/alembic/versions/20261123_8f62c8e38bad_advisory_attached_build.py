"""Build adjunta a la solicitud de asesoría (UI-12)

Revision ID: 8f62c8e38bad
Revises: ded325654c09
Create Date: 2026-11-23 19:03:51.425643

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# Identificador de la nueva migración.
revision: str = '8f62c8e38bad'
down_revision: Union[str, Sequence[str], None] = 'ded325654c09'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Columna nueva y opcional (migración aditiva); batch para SQLite en las pruebas
    with op.batch_alter_table("advisory_requests") as batch:
        batch.add_column(sa.Column("attached_build_id", sa.Integer(), nullable=True))
        batch.create_foreign_key(
            "fk_advisory_requests_attached_build", "builds", ["attached_build_id"], ["id"], ondelete="SET NULL"
        )


def downgrade() -> None:
    with op.batch_alter_table("advisory_requests") as batch:
        batch.drop_constraint("fk_advisory_requests_attached_build", type_="foreignkey")
        batch.drop_column("attached_build_id")
