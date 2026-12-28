---
name: secure_app
description: Audit and harden this app's security, one topic at a time. Verifies real vulnerabilities against the code, then proposes a remediation architecture with code changes and tests. Current topic - Access Control (OWASP) - covers missing auth checks, IDOR, privilege escalation, JWT/session, CORS, rate limiting. Use when the user runs /secure_app or asks to check, audit or improve the app's security (אבטחה, בקרת גישה, הרשאות, פרצות).
argument-hint: "[topic, default: access-control] [audit | fix AC-XX | verify]"
allowed-tools: Read, Glob, Grep, Bash, Write, Edit
---

# secure_app: בדיקת אבטחה ותיקון / security audit and remediation

## Topics / נושאים

| Topic | File | Finding IDs |
|---|---|---|
| Access Control (OWASP) | [references/access-control.md](references/access-control.md) | `AC-01`, `AC-02`, ... |

Read the topic file before starting: it holds the checklist, the target architecture and the output format. If the user asks for a topic with no file, say it isn't covered yet instead of improvising a checklist.

**To add a topic:** create `references/<topic>.md` with the same steps, add a row here with its own ID prefix, and mention the topic in the `description` above.

## Modes / מצבי עבודה

| Mode | What happens |
|---|---|
| `audit` (default) | Steps 1–5 of the topic. **Read-only:** report the findings and the plan, change no app code. |
| `fix AC-XX` | Implement the named findings, after the user approved them. Each fix comes with a test that fails before it and passes after. |
| `verify` | Step 6: run the checks and report which findings are closed. |

After an audit, stop and ask which findings to fix. Several fixes change behavior the user will notice (who sees which data, login length), so the choice is theirs.

## Project context / הקשר הפרויקט

[references/project-map.md](references/project-map.md) answers most of the "inputs expected" and says where each check lives. It is a starting point, not evidence: **open the current code before deciding on any finding.** If the map is out of date, fix it.

## Rules / כללים

- **אל תנחש / Don't guess.** בלי הוכחה מהקוד או מהרצה, הסטטוס הוא `Unknown`, ומציינים מה חסר.
- **אל תמציא / Don't invent** קוד, קבצים או נתיבים שלא קיימים בפרויקט. קוד חדש שמוצע בארכיטקטורה מסומן במפורש כחדש.
- **Frontend is UX, not security.** בדיקה ב־JS, ב־middleware של Next.js או הסתרת כפתור לא סוגרת פרצה. האכיפה חייבת להיות ב־server.
- **Test locally only.** בקשות בדיקה (`curl`, pytest) רצות רק מול `localhost` או מסד הבדיקות. לא מול האתר החי ב־Vercel ולא מול שירות של מישהו אחר.
- **Never touch real data.** בדיקות משתמשות ב־fixtures של pytest או בעותק של המסד, לא ב־`backend/budget.db`.
- **No secrets in output or code.** מציינים שסוד קיים ואיפה, בלי להדפיס את ערכו. סודות נשמרים ב־environment variables.
- **Keep findings out of the public repo.** הריפו ציבורי. דוח שמתאר פרצות פתוחות מוצג בצ'אט, ואם המשתמש רוצה לשמור אותו הוא נשמר תחת `notes/security/` (התיקייה `notes/` ב־`.gitignore`). לא כותבים פרצות פתוחות ב־commit message, ב־README או בקובצי ה־skill.
- **Language:** כותבים בעברית עם מונחים טכניים באנגלית.
