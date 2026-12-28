from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.grid import Grid, GridColumn, GridRow
from app.models.household import Household

MONTH_NAMES = [
    "ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני",
    "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר",
]

# 13-month span matching the Excel workbook: prior December + the 12 months of the year.
THIRTEEN_MONTH_LABELS = ["דצמבר"] + MONTH_NAMES

DEFAULT_GRIDS = [
    {
        "key": "monthly_balances",
        "title": "יתרות חודשיות",
        "columns": ["סה\"כ", "עו\"ש התחלתי (תחילת חודש)", "עו\"ש (סוף חודש)", "פיקדון", "השקעות"],
        "rows": THIRTEEN_MONTH_LABELS,
    },
    {
        "key": "monthly_summary",
        "title": "סיכום חודשי",
        "columns": ["חסכון חודשי", "הוצאות", "הכנסות"],
        "rows": MONTH_NAMES,
    },
    {
        "key": "fixed_expenses",
        "title": "הוצאות קבועות",
        "columns": THIRTEEN_MONTH_LABELS,
        "rows": ["שכ\"ד", "ועד", "חשמל", "ארנונה", "גז", "מים", "אינטרנט"],
    },
]


async def seed_household_grids(db: AsyncSession, household_id: str) -> None:
    """Add whichever default grids (matching the reference Excel) the household lacks. The caller commits."""
    result = await db.execute(select(Grid.key).where(Grid.household_id == household_id))
    existing = set(result.scalars().all())
    for spec in DEFAULT_GRIDS:
        if spec["key"] in existing:
            continue

        grid = Grid(household_id=household_id, key=spec["key"], title=spec["title"])
        db.add(grid)
        await db.flush()

        for i, label in enumerate(spec["columns"]):
            db.add(GridColumn(grid_id=grid.id, label=label, order_index=i))
        for i, label in enumerate(spec["rows"]):
            db.add(GridRow(grid_id=grid.id, label=label, order_index=i))


async def seed_default_grids(db: AsyncSession) -> None:
    """Make sure every household has the default grids."""
    for household_id in (await db.execute(select(Household.id))).scalars().all():
        await seed_household_grids(db, household_id)
    await db.commit()
