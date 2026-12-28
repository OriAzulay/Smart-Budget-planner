"""households: every user, month and grid belongs to one

Existing data moves into a single household together with all existing users, who
already shared it.

Revision ID: 7c1f0a9d2b46
Revises: 12e2594bc300
Create Date: 2026-12-28

"""
from datetime import datetime
from typing import Sequence, Union
from uuid import uuid4

from alembic import op
import sqlalchemy as sa


revision: str = '7c1f0a9d2b46'
down_revision: Union[str, None] = '12e2594bc300'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

OWNED_TABLES = ("users", "months", "grids")

# The first migration left the months.order_index constraint unnamed; this names it so it can be dropped.
NAMING = {"uq": "uq_%(table_name)s_%(column_0_name)s"}


def upgrade() -> None:
    households = op.create_table(
        'households',
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('name', sa.String(length=255), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    for table in OWNED_TABLES:
        op.add_column(table, sa.Column('household_id', sa.String(length=36), nullable=True))

    conn = op.get_bind()
    if any(conn.scalar(sa.text(f"SELECT COUNT(*) FROM {t}")) for t in OWNED_TABLES):
        household_id = str(uuid4())
        op.bulk_insert(
            households, [{"id": household_id, "name": "הבית שלנו", "created_at": datetime.utcnow()}]
        )
        for table in OWNED_TABLES:
            conn.execute(sa.text(f"UPDATE {table} SET household_id = :id"), {"id": household_id})

    with op.batch_alter_table('users') as batch:
        batch.alter_column('household_id', existing_type=sa.String(length=36), nullable=False)
        batch.create_foreign_key('fk_users_household_id', 'households', ['household_id'], ['id'])
        batch.create_index('ix_users_household_id', ['household_id'])
    with op.batch_alter_table('months', naming_convention=NAMING) as batch:
        batch.alter_column('household_id', existing_type=sa.String(length=36), nullable=False)
        batch.create_foreign_key('fk_months_household_id', 'households', ['household_id'], ['id'])
        batch.drop_constraint('uq_months_order_index', type_='unique')
        batch.create_unique_constraint('uq_month_household_order', ['household_id', 'order_index'])
    with op.batch_alter_table('grids') as batch:
        batch.alter_column('household_id', existing_type=sa.String(length=36), nullable=False)
        batch.create_foreign_key('fk_grids_household_id', 'households', ['household_id'], ['id'])
        batch.drop_index('ix_grids_key')
        batch.create_index('ix_grids_key', ['key'], unique=False)
        batch.create_unique_constraint('uq_grid_household_key', ['household_id', 'key'])


def downgrade() -> None:
    # Without households their budgets would mix, and the old unique constraints would fail.
    if (op.get_bind().scalar(sa.text("SELECT COUNT(*) FROM households")) or 0) > 1:
        raise RuntimeError("Can't downgrade: the database holds more than one household")

    with op.batch_alter_table('grids') as batch:
        batch.drop_constraint('uq_grid_household_key', type_='unique')
        batch.drop_constraint('fk_grids_household_id', type_='foreignkey')
        batch.drop_index('ix_grids_key')
        batch.create_index('ix_grids_key', ['key'], unique=True)
        batch.drop_column('household_id')
    with op.batch_alter_table('months') as batch:
        batch.drop_constraint('uq_month_household_order', type_='unique')
        batch.drop_constraint('fk_months_household_id', type_='foreignkey')
        batch.create_unique_constraint('uq_months_order_index', ['order_index'])
        batch.drop_column('household_id')
    with op.batch_alter_table('users') as batch:
        batch.drop_index('ix_users_household_id')
        batch.drop_constraint('fk_users_household_id', type_='foreignkey')
        batch.drop_column('household_id')
    op.drop_table('households')
