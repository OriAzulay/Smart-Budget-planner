<div align="center">

# 💰 Smart Budget · תקציב משפחתי

**A Hebrew, right-to-left family budget app: monthly income and expenses, yearly balances, and an in-browser analysis of any budget spreadsheet.**

[![CI](https://github.com/OriAzulay/Smart-Budget-planner/actions/workflows/ci.yml/badge.svg?branch=demo-mode)](https://github.com/OriAzulay/Smart-Budget-planner/actions/workflows/ci.yml)

[**▶ Try the live demo**](https://budgy-planner-demo.vercel.app) · [Features](#features) · [Screenshots](#screenshots) · [How it works](#how-it-works) · [Run locally](#run-locally)

![A tour of the demo: the welcome dialog, the guided tour, and the results analysis](docs/media/tour.gif)

</div>

> **About the demo:** a guided tour shows new visitors around, and the "?" button brings it back. It runs entirely in your browser and starts empty, so you can enter your own numbers. Nothing is saved, and a refresh starts over. On the analysis page, *"נסו עם נתוני דוגמה"* loads two years of a fictional family's budget.

## Features

**Budget tracking**
- A tab for every month with income, fixed and variable expenses, and opening and closing balances
- Editable yearly tables for monthly balances, savings, and recurring house expenses, with row and column totals
- Light and dark themes, a full right-to-left Hebrew UI, admin-only user management, and a shared budget per household

**Results analysis** (`/analysis`)
Upload one or more `.xlsx` budget workbooks, or press *"נסו עם נתוני דוגמה"* to load sample data. The file is parsed in the browser and never leaves it. The page shows:

| Area | What it shows |
|---|---|
| Overview | Income, expenses and balance per month and for the year, savings rate, monthly averages |
| Trends | Income vs. expenses over time, unusual months (holidays, vacations, back to school), one-off expenses above a threshold you choose, month-over-month and year-over-year change, cumulative savings |
| Categories | Average spending by category, fixed vs. variable, necessary vs. optional (adjustable), growing categories, the 10 largest expenses |
| Income | Stability across months, likely bonus months, a breakdown by source |
| Planning | Editable budget vs. actual with colour-coded status, an emergency-fund target of 3–6 months of fixed costs, a year-end forecast at the current pace |
| Metrics & alerts | Housing-to-income ratio, average daily spend, surplus vs. deficit months, and a per-category alert summary |

There is also a downloadable Excel template in the expected format.

## Screenshots

The screenshots show the demo with its sample data, which one click loads. Without it, the live demo starts empty.

| | Light | Dark |
|---|---|---|
| Dashboard | ![Dashboard, light](docs/media/light-dashboard.png) | ![Dashboard, dark](docs/media/dark-dashboard.png) |
| Guided tour | ![Guided tour, light](docs/media/light-tour.png) | ![Guided tour, dark](docs/media/dark-tour.png) |
| Month tab | ![Month tab, light](docs/media/light-month.png) | ![Month tab, dark](docs/media/dark-month.png) |
| Analysis: summary | ![Analysis summary, light](docs/media/light-analysis-banner.png) | ![Analysis summary, dark](docs/media/dark-analysis-banner.png) |
| Analysis: trends | ![Analysis trends, light](docs/media/light-analysis-trends.png) | ![Analysis trends, dark](docs/media/dark-analysis-trends.png) |
| Analysis: categories | ![Analysis categories, light](docs/media/light-analysis-categories.png) | ![Analysis categories, dark](docs/media/dark-analysis-categories.png) |
| Analysis: budget | ![Budget vs. actual, light](docs/media/light-analysis-budget.png) | ![Budget vs. actual, dark](docs/media/dark-analysis-budget.png) |

## How it works

```mermaid
flowchart LR
  subgraph Browser
    UI["Next.js 14 app<br/>(App Router, RTL)"]
    API["lib/api.ts<br/>axios client"]
    Mock["Demo adapter<br/>lib/demo"]
    XLSX["Workbook parser + analysis<br/>lib/analysis (exceljs)"]
  end
  Auth["NextAuth v5<br/>credentials"]
  Backend["FastAPI<br/>async SQLAlchemy 2"]
  DB[("SQLite / PostgreSQL<br/>Alembic migrations")]

  UI --> API
  API -- "normal mode" --> Backend --> DB
  API -- "demo mode" --> Mock
  UI --> XLSX
  UI --> Auth -- "JWT" --> Backend
```

- **Normal mode:** the Next.js frontend talks to a FastAPI backend over a JWT-authenticated REST API (routers → services → schemas/models).
- **Demo mode** (`NEXT_PUBLIC_DEMO_MODE=true`): an axios adapter answers every API call in the browser from an in-memory store that starts empty, with the same response shapes as the backend. Sign-in is automatic and no server is needed, so the demo deploys as a plain Next.js app.
- **Analysis:** `lib/analysis/parseWorkbook.ts` finds tables in the workbook by their header text rather than fixed cell positions, and reads the user's own category mapping from the formulas in each month sheet. `lib/analysis/analyze.ts` turns that into the numbers above.

More detail on the code is in [ARCHITECTURE.md](ARCHITECTURE.md).

### Tech stack

| Layer | Tools |
|---|---|
| Frontend | Next.js 14, React 18, TypeScript, Tailwind CSS, Recharts, NextAuth v5, exceljs |
| Backend | FastAPI, SQLAlchemy 2 (async), Alembic, Pydantic, python-jose, passlib |
| Data | SQLite for development, PostgreSQL via Docker Compose |
| Tests | Vitest + Testing Library (frontend), pytest + httpx (backend) |

## Run locally

### Demo mode: no backend needed

```bash
cd frontend
npm install
NEXT_PUBLIC_DEMO_MODE=true npm run dev:demo
```

Open http://localhost:3001. You're signed in automatically.

### Full app

**Backend** (Python 3.11+)

```bash
cd backend
python -m venv venv
venv\Scripts\activate            # macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
copy .env.example .env           # macOS/Linux: cp .env.example .env
python -c "import secrets; print(secrets.token_urlsafe(48))"   # put this in .env as SECRET_KEY
alembic upgrade head
python create_admin.py           # creates admin@admin.com and asks for a password
uvicorn app.main:app --reload --port 8000
```

**Frontend** (Node 18+)

```bash
cd frontend
npm install
copy .env.local.example .env.local
npm run dev
```

Open http://localhost:3000. API docs are at http://localhost:8000/docs. On Windows, `start-dev.bat` starts both servers.

## Deploy the demo

The demo is a standard Next.js app, so it runs on Vercel's free tier:

1. Import the repository in Vercel and set **Root Directory** to `frontend`.
2. Add the environment variable `NEXT_PUBLIC_DEMO_MODE=true`. `AUTH_SECRET` is optional in demo mode, since the session holds only the fictional demo user.
3. Set the production branch to `demo-mode` (Settings → Environments → Production) and deploy.

## Tests

```bash
cd frontend && npm test          # Vitest
cd backend && pytest             # pytest
```

## Refreshing the screenshots

The images in `docs/media` come from a script, so they can be regenerated after UI changes:

```bash
cd frontend
npx playwright install chromium   # first time only
NEXT_PUBLIC_DEMO_MODE=true npm run build
npm start -- -p 3001              # leave running, then in a second terminal:
npm run media
```

## בעברית

**תקציב משפחתי** היא אפליקציה לניהול תקציב הבית בעברית: לשונית לכל חודש עם הכנסות, הוצאות קבועות ומשתנות ויתרות עו"ש, וטבלאות שנתיות של יתרות, חיסכון והוצאות קבועות. בעמוד **ניתוח תוצאות** מעלים קובץ Excel, והוא מנותח בדפדפן בלבד, בלי שום נתון שנשלח לשרת. הניתוח כולל תמונת מצב, מגמות, חודשים והוצאות חריגים, התפלגות לפי קטגוריות, יציבות ההכנסה, תקציב מול ביצוע, קרן חירום, תחזית לסוף השנה והתראות.

ב[גרסת הדמו](https://budgy-planner-demo.vercel.app) מתחילים מטבלאות ריקות ומזינים נתונים משלכם. שום שינוי לא נשמר, ובעמוד הניתוח אפשר לטעון נתוני דוגמה של משפחה פיקטיבית.
