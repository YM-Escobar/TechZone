"""Favoritos (RF-009) y preferencias del usuario (RF-007)

Revision ID: ded325654c09
Revises: c840f98714a3
Create Date: 2026-11-23 18:15:31.934108

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# Identificador de la nueva migración.
revision: str = 'ded325654c09'
down_revision: Union[str, Sequence[str], None] = 'c840f98714a3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('favorites',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('product_id', sa.Integer(), nullable=True),
    sa.Column('build_id', sa.Integer(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    sa.CheckConstraint('(product_id IS NULL) <> (build_id IS NULL)', name='ck_favorites_product_xor_build'),
    sa.ForeignKeyConstraint(['build_id'], ['builds.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['product_id'], ['products.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('user_id', 'build_id', name='uq_favorites_user_build'),
    sa.UniqueConstraint('user_id', 'product_id', name='uq_favorites_user_product')
    )
    op.create_index(op.f('ix_favorites_user_id'), 'favorites', ['user_id'], unique=False)
    op.add_column('users', sa.Column('budget_usd', sa.Numeric(precision=10, scale=2), nullable=True))
    op.add_column('users', sa.Column('preferred_use', sa.String(length=30), nullable=True))
    op.add_column('users', sa.Column('current_hardware', sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column('users', 'current_hardware')
    op.drop_column('users', 'preferred_use')
    op.drop_column('users', 'budget_usd')
    op.drop_index(op.f('ix_favorites_user_id'), table_name='favorites')
    op.drop_table('favorites')
