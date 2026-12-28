from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.household import Household
from app.services.grid_service import seed_household_grids

DEFAULT_HOUSEHOLD_NAME = "הבית שלנו"


async def create_household(db: AsyncSession, name: str) -> Household:
    """Add a household with its default grids. The caller commits."""
    household = Household(name=name)
    db.add(household)
    await db.flush()
    await seed_household_grids(db, household.id)
    return household


async def get_or_create_first_household(db: AsyncSession) -> Household:
    """The oldest household, created if the database has none yet. The caller commits."""
    result = await db.execute(select(Household).order_by(Household.created_at).limit(1))
    return result.scalar_one_or_none() or await create_household(db, DEFAULT_HOUSEHOLD_NAME)
