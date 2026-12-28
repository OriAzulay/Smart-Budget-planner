# Access Control: audit & remediation / ביקורת ותיקון בקרת גישה

## Purpose / מטרה

לאמת אילו חולשות מהסעיף **Access Control** של OWASP קיימות בפרויקט בפועל, ולהציע ארכיטקטורה שסוגרת אותן.
Verify which weaknesses from the OWASP **Access Control** section actually exist in the project, and propose an architecture that closes them.

## Inputs / קלטים נדרשים

ודא שיש לך את אלה לפני הניתוח. רובם מופיעים ב־[project-map.md](project-map.md); אמת אותם מול הקוד.
Make sure you have these before the analysis. Most are in [project-map.md](project-map.md); confirm them against the code.

1. **קוד או מבנה הפרויקט** / Project code or folder structure
2. **רשימת נתיבי API ודפים** / List of API routes and pages
3. **מנגנון האימות הנוכחי** (אין / session / JWT / OAuth) / Current auth mechanism
4. **תפקידים קיימים** (guest, user, admin) / Existing roles
5. **הגדרות CORS והפלטפורמה** / CORS settings and platform
6. **מודל הנתונים**: אילו רשומות שייכות לאילו משתמשים / Data model: which records belong to which users

אם חסר מידע קריטי, **שאל לפני שממשיך**, ואל תניח הנחות שישנו את המסקנות.
If critical information is missing, **ask before continuing**, and make no assumptions that would change the conclusions.

## Step 1: Inventory / מיפוי

- רשום את כל נקודות הכניסה: דפים, API routes ופונקציות serverless.
  List all entry points: pages, API routes and serverless functions.
- סמן כל אחת: ציבורית / מוגנת / לא ברור.
  Mark each one: public / protected / unclear.

גזור את רשימת ה־API מהקוד, לא מהזיכרון. הטבלה חייבת לכלול כל נתיב, גם כאלה שלא נוצרו ידנית (`/docs`, `/openapi.json`).
Derive the API list from the code, not from memory. The table must include every route, including generated ones (`/docs`, `/openapi.json`).

## Step 2: Verify each risk / אימות כל סיכון

לכל סיכון קבע סטטוס אחד, והוכח אותו עם קטע קוד או נתיב ספציפי:
Give each risk one status, and prove it with a specific code snippet or route:

- `Verified`: הפרצה קיימת והוכחה / the weakness exists and is proven
- `Not present`: נבדק ולא קיים, עם הקוד שמונע אותו / checked and absent, citing the code that prevents it
- `Unknown`: לא ניתן לקבוע, ומה חסר / cannot be determined, and what is missing

| # | Risk / סיכון | What to check / מה לבדוק |
|---|---|---|
| 1 | Deny by default violated / הפרת deny by default | האם יש נתיב מוגן שנגיש ללא אימות? האם נתיב חדש ייחסם אם שוכחים להוסיף לו בדיקה? |
| 2 | Access control only in frontend / בקרה רק בצד לקוח | האם הבדיקה נמצאת ב־JS בלבד? מה יחזיר `curl` ישיר ל־API? |
| 3 | IDOR / Insecure Direct Object Reference | האם `id` מתקבל מהלקוח והרשומה נשלפת ללא בדיקת בעלות? האם בכלל יש לרשומה בעלים? |
| 4 | Missing checks on POST/PUT/PATCH/DELETE | האם כל מתודה שמשנה נתונים בודקת הרשאה? |
| 5 | Privilege escalation / עליית הרשאות | האם role מגיע מ־request, cookie, hidden field או localStorage, ונסמכים עליו? האם אפשר לשלוח `role` בהרשמה או בעדכון? |
| 6 | Force browsing / גישה ישירה לעמודים מוגנים | האם עמודי ניהול ונתיבי admin נגישים ישירות? |
| 7 | JWT / session weaknesses | אלגוריתם, `alg: none`, `exp`, `aud`, `iss`, logout, revocation, וחוזק הסוד |
| 8 | CORS misconfiguration | `Access-Control-Allow-Origin: *` עם credentials, או origin שמוחזר בלי אימות |
| 9 | Missing rate limiting / logging | האם יש הגבלת ניסיונות ב־login? האם כשלי הרשאה נרשמים? |
| 10 | Directory listing / exposed metadata | קובצי `.git`, `.env`, מסד נתונים או גיבוי שנגישים דרך האתר או נמצאים ב־git |
| 11 | Missing access control tests | האם יש unit/integration tests לבקרת גישה? אילו נתיבים לא מכוסים? |

## Step 3: Severity & evidence / חומרה וראיות

לכל ממצא שאומת רשום / For every verified finding, record:

- **ID**: `AC-01`, `AC-02`, ...
- **Severity**: Critical / High / Medium / Low, לפי הסיכוי לגישה לא מורשית והנזק / by likelihood of unauthorized access and damage
- **Location**: קובץ, שורה ונתיב / file, line and route
- **Evidence**: קטע קוד או בקשה שמוכיחים את הפרצה / the code or request that proves it
- **Exploit scenario**: תרחיש תקיפה בשתי שורות / an attack scenario in two lines

קבע חומרה לפי איך שהאפליקציה רצה בפועל, וציין אם היא משתנה כשה־backend נחשף לאינטרנט.
Rate severity by how the app actually runs, and say if it changes once the backend is exposed to the internet.

## Step 4: Target architecture / ארכיטקטורת יעד

1. **Single server-side enforcement point**: מנגנון אחד עם `require_auth`, `require_role`, `require_ownership`. כאן זה `backend/app/dependencies.py`, ולא helper ב־frontend.
2. **Deny by default**: כל נתיב נחסם אלא אם סומן במפורש כציבורי.
3. **Ownership checks**: כל שליפה או שינוי בודקים `record.owner_id == user.id` או הרשאה מפורשת. עדיף לסנן כבר בשאילתה.
4. **Server-derived identity**: זהות ותפקיד מגיעים מה־token או ה־session שנחתמו בשרת, לעולם לא מהלקוח.
5. **Minimal CORS**: same-origin כברירת מחדל, ו־origins ספציפיים בלבד אם נדרש.
6. **Token lifecycle**: access token קצר, refresh tokens עם rotation ו־revocation, ו־logout שמבטל אותם בשרת.
7. **Rate limiting & logging**: על login ועל נתיבים רגישים, ולוג לכל כשל הרשאה (בלי סיסמאות או tokens).
8. **Testable**: כל כלל הרשאה ניתן לבדיקה אוטומטית.

לכל רכיב ציין **איזו פרצה (AC-XX) הוא סוגר**. רכיב שלא סוגר ממצא לא נכנס לתוכנית.
For each component, state **which finding (AC-XX) it closes**. A component that closes no finding stays out of the plan.

**JWT הוא לא פתרון קסם.** הסבר מתי session או opaque token עדיפים, למשל כשצריך logout מיידי או ביטול גישה בשרת.
**JWT is not a silver bullet.** Explain when a session or opaque token is better, for example when logout or revocation must take effect immediately.

**פלטפורמה / Platform:** האכיפה נכנסת איפה שה־API רץ. ב־FastAPI זה dependency. אם יתווספו Vercel serverless functions תחת `/api`, קובצי העזר מתחילים ב־`_` כדי שלא ייחשפו כנתיבים.

## Step 5: Remediation plan / תוכנית תיקון

סדר לפי עדיפות / Order by priority:

1. תיקונים מיידיים (Critical/High), עם קוד מתוקן מלא / Immediate fixes, with complete corrected code
2. תיקוני מבנה: ארכיטקטורה ומנגנון מרכזי / Structural fixes: architecture and the central mechanism
3. שיפורים: rate limit, logging, tests, CORS / Improvements

לכל תיקון: הקובץ לשינוי, קוד לפני ואחרי, ובדיקה שמוכיחה שהפרצה נסגרה.
For each fix: the file to change, before/after code, and a test that proves the gap is closed.

שינוי במודל הנתונים דורש גם Alembic migration ותשובה לשאלה למי שייכות הרשומות הקיימות. שאל את המשתמש, אל תחליט לבד.
A data-model change also needs an Alembic migration and an answer to who owns the existing records. Ask the user; don't decide alone.

## Step 6: Verification / אימות לאחר התיקון

הוכח עם pytest (עדיף) או `curl` מול `localhost` / Prove with pytest (preferred) or `curl` against `localhost`:

- נתיב מוגן מחזיר `401` ללא token / a protected route returns `401` without a token
- משתמש רגיל מקבל `403` על נתיב admin / a regular user gets `403` on an admin route
- משתמש A לא מגיע לרשומה של משתמש B (`403` או `404`) / user A can't reach user B's record
- בקשת `OPTIONS` מ־origin לא מורשה לא מקבלת `Access-Control-Allow-Origin` / a preflight from an unknown origin gets no `Access-Control-Allow-Origin`
- הרשמה או עדכון עם `role: admin` לא מעלים הרשאות / registering or updating with `role: admin` grants nothing

`HTTPBearer` של FastAPI החזיר בגרסאות ישנות `403` כשאין token. בדוק מה הגרסה המותקנת מחזירה לפני שקובעים שהבדיקה נכשלה.
FastAPI's `HTTPBearer` returned `403` for a missing token in older versions. Check what the installed version returns before calling the test a failure.

## Output format / פורמט הפלט

1. **Project summary / סיכום הפרויקט**
2. **Findings table / טבלת ממצאים**: כל 11 הסיכונים, גם אלה שלא נמצאו / all 11 risks, including those not found

   | ID | Risk | Status (Verified / Not present / Unknown) | Severity | Location |
   |---|---|---|---|---|

3. **Evidence & exploit scenarios / ראיות ותרחישי תקיפה**
4. **Target architecture / ארכיטקטורת יעד**, עם תרשים טקסטואלי / with a text diagram
5. **File structure after the fix / מבנה הקבצים לאחר התיקון**
6. **Code changes / שינויי קוד**
7. **Tests & verification / בדיקות ואימות**
8. **Open questions / שאלות פתוחות**
