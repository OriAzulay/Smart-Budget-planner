# Project map for security work / מפת הפרויקט

Where things are, not what is wrong with them. Written 2026-12-28; confirm against the code before relying on it. **Don't record findings here: this file is in a public repo.**

## Two deployments / שתי תצורות

| | Full app | Public demo |
|---|---|---|
| Runs | Next.js + FastAPI + SQLite, on the user's machine (`start-dev.bat`) | Next.js only, on Vercel, built from the `demo-mode` branch |
| Data | Real family budget in `backend/budget.db` | Fictional, in browser memory (`frontend/lib/demo/`) |
| Auth | Email and password, JWT from FastAPI | Automatic sign-in as a demo user, with a fixed fallback secret in `lib/auth.ts` |
| Security weight | Real: access control must hold here | Low: no backend and no personal data. Check only that demo code can't switch on in the full app. |

Audit the full app first. State for every finding which deployment it affects.

## Where to look / איפה לבדוק

| Input | Location |
|---|---|
| API routes | `backend/app/routers/{auth,users,stats,grids,months}.py`, registered in `backend/app/main.py` |
| Auth and role dependencies | `backend/app/dependencies.py`: `get_current_user`, `get_household_id`, `require_admin` |
| Password hashing, JWT create/decode | `backend/app/services/auth_service.py` |
| Token lifetime, algorithm, secret | `backend/app/config.py`, `backend/.env` (check names only, don't print values), `docker-compose.yml` |
| Request bodies clients can send | `backend/app/schemas/` |
| Data model and ownership | `backend/app/models/`: `Household` owns `User`, `Grid` and `Month`; `backend/tests/test_households.py` |
| CORS | `CORSMiddleware` in `backend/app/main.py` |
| Admin account setup | `backend/create_admin.py` (prompts for the password) |
| Frontend session and token | `frontend/lib/auth.ts` (NextAuth v5), `frontend/lib/api.ts` (Bearer header) |
| Frontend route guards (UX only) | `frontend/middleware.ts`, `frontend/components/layout/Sidebar.tsx` |
| Existing tests | `backend/tests/` (fixtures in `conftest.py`), `.github/workflows/ci.yml` |

Roles: `admin` and `user` (`UserRole`). Anything without a valid token is a guest.

## Useful commands / פקודות

Run from `backend/`.

List every route the app exposes:

```bash
PYTHONIOENCODING=utf-8 venv/Scripts/python.exe -c "from app.main import app; print('\n'.join(sorted(f'{m:7} {p}' for p, ops in app.openapi()['paths'].items() for m in map(str.upper, ops))))"
```

The generated `/docs`, `/redoc` and `/openapi.json` pages aren't in that list; add them by hand.

Run the tests, which use an in-memory database:

```bash
venv/Scripts/python.exe -m pytest -q
```

Check that no secret or database is tracked by git:

```bash
git ls-files | grep -iE '\.env($|\.)|\.db$|\.pem$|id_(rsa|ed25519)|backup'
```

Only the `.env.example` files should appear.
