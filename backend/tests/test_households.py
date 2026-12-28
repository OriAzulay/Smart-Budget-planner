"""One household must never see or change another household's budget."""
import pytest
import pytest_asyncio
from sqlalchemy import func, select

from app.models.grid import Grid, GridCell, GridColumn, GridRow
from app.models.household import Household
from app.models.month import Month, MonthLineItem
from app.models.user import User, UserRole
from app.services.grid_service import DEFAULT_GRIDS, seed_default_grids
from create_admin import set_admin_password
from tests.conftest import auth_headers

pytestmark = pytest.mark.asyncio

NEW_USER = {"name": "New User", "email": "new@example.com", "password": "a-long-password"}


@pytest_asyncio.fixture
async def budget(client, session_factory, regular_user):
    """A budget of regular_user's household: a month with one row, and a grid with one cell."""
    async with session_factory() as session:
        await seed_default_grids(session)
    headers = auth_headers(regular_user)
    month = (await client.post("/months", json={"name": "January"}, headers=headers)).json()
    item = (
        await client.post(
            f"/months/{month['id']}/line-items",
            json={"category": "income", "source": "Salary", "amount": 5000},
            headers=headers,
        )
    ).json()
    grid = (await client.get("/grids/fixed_expenses", headers=headers)).json()
    row, column = grid["rows"][0]["id"], grid["columns"][0]["id"]
    cell = {"row_id": row, "column_id": column, "value": 42}
    assert (await client.put("/grids/fixed_expenses/cells", json=cell, headers=headers)).status_code == 200
    return {"month": month["id"], "item": item["id"], "row": row, "column": column}


async def _snapshot(session_factory):
    async with session_factory() as session:
        rows = []
        for model in (Month, MonthLineItem, Grid, GridColumn, GridRow, GridCell):
            result = await session.execute(select(*model.__table__.columns).order_by(model.id))
            rows.append(result.all())
        return rows


@pytest.mark.parametrize(
    "method, path, body",
    [
        ("GET", "/months/{month}", None),
        ("PATCH", "/months/{month}", {"name": "Hacked"}),
        ("DELETE", "/months/{month}", None),
        ("POST", "/months/{month}/line-items", {"category": "income", "source": "x", "amount": 1}),
        ("PATCH", "/months/{month}/line-items/{item}", {"amount": 1}),
        ("DELETE", "/months/{month}/line-items/{item}", None),
        ("DELETE", "/grids/fixed_expenses/rows/{row}", None),
        ("DELETE", "/grids/fixed_expenses/columns/{column}", None),
    ],
)
async def test_other_household_gets_404(
    client, session_factory, budget, outsider, method, path, body
):
    # The outsider's household has a grid with the same key.
    async with session_factory() as session:
        await seed_default_grids(session)
    before = await _snapshot(session_factory)

    resp = await client.request(
        method, path.format(**budget), json=body, headers=auth_headers(outsider)
    )

    assert resp.status_code == 404
    assert await _snapshot(session_factory) == before


async def test_other_household_cannot_write_cells(client, session_factory, budget, outsider):
    async with session_factory() as session:
        await seed_default_grids(session)
    before = await _snapshot(session_factory)
    resp = await client.put(
        "/grids/fixed_expenses/cells",
        json={"row_id": budget["row"], "column_id": budget["column"], "value": 1},
        headers=auth_headers(outsider),
    )
    assert resp.status_code == 400
    assert await _snapshot(session_factory) == before


async def test_lists_and_grids_hold_only_own_data(client, session_factory, budget, outsider):
    async with session_factory() as session:
        await seed_default_grids(session)
    headers = auth_headers(outsider)
    assert (await client.get("/months", headers=headers)).json() == []
    grid = (await client.get("/grids/fixed_expenses", headers=headers)).json()
    assert budget["row"] not in {r["id"] for r in grid["rows"]}


async def test_new_month_ignores_other_households(client, budget, outsider):
    resp = await client.post("/months", json={"name": "January"}, headers=auth_headers(outsider))
    assert resp.status_code == 200
    assert resp.json()["order_index"] == 1
    assert resp.json()["line_items"] == []


async def test_household_members_share_the_budget(client, budget, admin_user):
    headers = auth_headers(admin_user)
    month = await client.get(f"/months/{budget['month']}", headers=headers)
    assert month.json()["total_income"] == 5000
    resp = await client.patch(
        f"/months/{budget['month']}/line-items/{budget['item']}", json={"amount": 6000}, headers=headers
    )
    assert resp.status_code == 200


async def test_admin_role_does_not_open_other_budgets(client, session_factory, budget, outsider):
    async with session_factory() as session:
        (await session.get(User, outsider.id)).role = UserRole.ADMIN
        await session.commit()
    resp = await client.get(f"/months/{budget['month']}", headers=auth_headers(outsider))
    assert resp.status_code == 404


async def test_register_joins_the_admins_household(client, session_factory, admin_user):
    # A household_id in the body is not a field clients can set.
    resp = await client.post(
        "/auth/register", json={**NEW_USER, "household_id": "other"}, headers=auth_headers(admin_user)
    )
    assert resp.status_code == 200
    assert resp.json()["household_name"] == "Household A"
    async with session_factory() as session:
        assert (await session.get(User, resp.json()["id"])).household_id == admin_user.household_id


async def test_register_can_start_a_new_household(client, session_factory, admin_user, budget):
    resp = await client.post(
        "/auth/register",
        json={**NEW_USER, "household_name": "  Household C "},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["household_name"] == "Household C"

    async with session_factory() as session:
        headers = auth_headers(await session.get(User, resp.json()["id"]))
    assert (await client.get("/months", headers=headers)).json() == []
    for spec in DEFAULT_GRIDS:
        assert (await client.get(f"/grids/{spec['key']}", headers=headers)).status_code == 200


async def test_register_rejects_blank_household_name(client, admin_user):
    resp = await client.post(
        "/auth/register", json={**NEW_USER, "household_name": " "}, headers=auth_headers(admin_user)
    )
    assert resp.status_code == 422


async def test_patching_a_user_cannot_move_them(client, session_factory, admin_user, regular_user, outsider):
    await client.patch(
        f"/users/{regular_user.id}",
        json={"household_id": outsider.household_id},
        headers=auth_headers(admin_user),
    )
    async with session_factory() as session:
        assert (await session.get(User, regular_user.id)).household_id == regular_user.household_id


async def test_first_admin_gets_a_household_with_grids(db_session):
    await set_admin_password(db_session, "admin@admin.com", "a-long-password")
    await set_admin_password(db_session, "second@admin.com", "a-long-password")
    assert await db_session.scalar(select(func.count(Household.id))) == 1
    assert await db_session.scalar(select(func.count(Grid.id))) == len(DEFAULT_GRIDS)
