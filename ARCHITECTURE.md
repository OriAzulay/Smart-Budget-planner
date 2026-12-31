# Architecture

How Smart Budget is put together. The [README](README.md) covers setup and features; this file is for working on the code.

## Overview

```mermaid
flowchart LR
  subgraph frontend["frontend/ (Next.js 14)"]
    Pages["app/ pages"]
    Components["components/"]
    ApiClient["lib/api.ts"]
    Demo["lib/demo<br/>(demo mode)"]
    Analysis["lib/analysis<br/>(workbook parsing)"]
    NextAuth["lib/auth.ts<br/>NextAuth v5"]
  end
  subgraph backend["backend/ (FastAPI)"]
    Routers["app/routers"]
    Services["app/services"]
    Models["app/models + schemas"]
  end
  DB[("SQLite / PostgreSQL")]

  Pages --> Components --> ApiClient
  ApiClient -- "normal mode, Bearer JWT" --> Routers --> Services --> Models --> DB
  ApiClient -- "demo mode" --> Demo
  Components --> Analysis
  NextAuth -- "login" --> Routers
```

There are two ways to run the frontend:

| Mode | Data | Sign-in | Used for |
|---|---|---|---|
| Normal | FastAPI backend and a database | Email and password through NextAuth, which gets a JWT from `/auth/login` | Local use |
| Demo (`NEXT_PUBLIC_DEMO_MODE=true`) | An in-memory store in the browser that starts empty | Automatic, as a fictional demo user | The public deployment on Vercel |

## Repository layout

```
backend/
  app/
    main.py            FastAPI app, CORS, router registration, seeds the default grids on startup
    config.py          Settings from the environment (DATABASE_URL, SECRET_KEY, ...)
    database.py        Async engine and session factory
    dependencies.py    get_current_user, get_household_id and admin checks (Bearer JWT)
    models/            SQLAlchemy 2 models: Household, User, Grid/GridColumn/GridRow/GridCell, Month/MonthLineItem
    schemas/           Pydantic request and response models
    routers/           auth, users, stats, grids, months
    services/          auth (bcrypt, JWT), households, grid seeding, month creation
  alembic/             Migrations; the schema is owned by Alembic, not create_all
  tests/               pytest with an in-memory SQLite database and httpx

frontend/
  app/
    (auth)/            login
    (dashboard)/       dashboard (main grids, house expenses, month tabs), analysis, users
    api/auth/          NextAuth route handlers
  components/
    dashboard/         GridTable, MonthLineItemTable, BudgetTabBar, UsersTable
    analysis/          The results analysis page: view, banner, sections, charts
    demo/              DemoBanner
    tour/              The demo's welcome dialog, guided tour and help button
    layout/, theme/, ui/
  lib/
    api.ts             axios client: adds the JWT, signs out on 401, uses the demo adapter in demo mode
    auth.ts            NextAuth credentials provider
    analysis/          parseWorkbook, analyze, budgetTemplate, months
    demo/              config, seed, mockApi, demoWorkbook
  scripts/
    capture-media.mjs  Playwright screenshots and the README tour GIF

docs/media/            Images used by the README
.claude/skills/        Project skills, e.g. upload_xml, which imports a workbook into the local database
```

## Backend

Requests go through **routers → services → models**, with Pydantic schemas at the edges. User management requires the admin role.

**Households own the budget.** Every user, month and grid belongs to one household, and its members share everything in it. Budget endpoints depend on `get_household_id` and filter every query by it, so another household's records answer 404, also for admins. A new budget endpoint must do the same; `tests/test_households.py` is the place to cover it. The admin role manages the users of all households.

| Router | Endpoints | Notes |
|---|---|---|
| `auth` | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` | Register is admin only; the new user joins the admin's household, or starts a new one when `household_name` is sent. Login returns a JWT signed with `SECRET_KEY`; the server refuses to start with an example or short secret. |
| `users` | list, get, update, delete | Admin only |
| `stats` | `GET /stats/overview` | User counts |
| `grids` | get a grid by key, add or delete rows and columns, upsert a cell | Three grids are seeded for each household: `monthly_balances`, `monthly_summary`, `fixed_expenses` |
| `months` | list, create, get, update, delete; add, update or delete line items | A new month copies the household's first month's rows with the amounts at zero. Totals are computed per request. |

Line items have a category of `income`, `fixed_expense` or `variable_expense`.

## Frontend

- **Pages** are client components that load data through `lib/api.ts`. The `(dashboard)` layout adds the sidebar, the top bar and, in demo mode, the demo banner.
- **Auth:** `middleware.ts` sends signed-out visitors from `/dashboard` and `/analysis` to `/login`. In demo mode the login page signs in automatically.
- **Theme:** light and dark palettes are CSS variables in `app/globals.css`, exposed as Tailwind tokens (`bg-surface`, `text-income`, ...). Recharts needs plain colors, so the chart components mirror the tokens.
- **RTL:** the whole UI is `dir="rtl"`. Charts render in an LTR container so time runs left to right, and money values are wrapped in bidi isolates (`components/analysis/format.ts`).

## Results analysis

Everything happens in the browser. The uploaded file is never sent anywhere.

1. **`parseWorkbook.ts`** reads `.xlsx` files with exceljs. Like the `upload_xml` skill, it finds tables by their header text rather than fixed cell positions:
   - Month sheets are named `<month>_<yy>`, for example `ינואר_26`.
   - Fixed and variable expense rows come from the `=SUM(Cx:Cy)` formulas under the summary labels.
   - Categories come from the formulas in the sheet's "מקור ההוצאה" table.
   - Totals and balances come from the "עמוד ראשי" sheet, so transfers such as a deposit redemption aren't counted as income.
2. **`analyze.ts`** merges any number of workbooks into one record per calendar month and computes everything the page shows. Months after today are ignored, and the running month is left out of the averages.
3. **`budgetTemplate.ts`** builds an empty workbook in the same layout for users to download.

## Demo mode

- **`lib/demo/config.ts`** holds the flag and the demo user.
- **`lib/demo/mockApi.ts`** is an axios adapter that answers every route `lib/api.ts` calls, with the same response shapes as FastAPI. Its store is a module variable, so a page refresh empties it again.
- **`lib/demo/seed.ts`** generates two years of a fictional family's budget from fixed rules and a seeded random source. It names the month tabs, and `demoWorkbook.ts` fills the Excel template with it for the analysis page's sample data.
- **`lib/auth.ts`** returns the demo user without calling a backend, and falls back to a fixed secret, since the session holds nothing real.

### Guided tour

First-time visitors get a welcome dialog and a 16-step tour; the "?" button restarts it or explains the current page.

- **`components/tour/tourSteps.ts`** lists the steps as data. Each names its page and the `data-tour` attribute of the element it highlights, so keep those attributes when changing a component.
- **`components/tour/DemoTour.tsx`** holds the current step, moves between pages and waits for elements that load late. [driver.js](https://driverjs.com) draws the highlight and the popover.
- `localStorage` remembers that the visitor saw the welcome dialog. `sessionStorage` keeps the current step, so the tour continues after the sample data reloads the page.

Code that runs in the Next.js middleware (Edge runtime) must not import exceljs. That is why the month names live in `lib/analysis/months.ts`.

## Testing and CI

| Where | Command | What it covers |
|---|---|---|
| `frontend/` | `npm test` | Vitest and Testing Library: components, workbook parsing and analysis, the demo API and sample workbooks |
| `backend/` | `pytest` | Every router against an in-memory SQLite database |

`.github/workflows/ci.yml` runs both suites and a demo-mode production build on every push and pull request.
