"""Consentimiento de términos en users (RNF-009, Ley 1581)

Revision ID: 8d78c56a4bcb
Revises: 135c9d6cc109
Create Date: 2026-11-23 17:58:22.501504

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# Identificador de la nueva migración.
revision: str = '8d78c56a4bcb'
down_revision: Union[str, Sequence[str], None] = '135c9d6cc109'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('users', sa.Column('terms_accepted_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('users', sa.Column('terms_version', sa.String(length=20), nullable=True))


def downgrade() -> None:
    op.drop_column('users', 'terms_version')
    op.drop_column('users', 'terms_accepted_at')
