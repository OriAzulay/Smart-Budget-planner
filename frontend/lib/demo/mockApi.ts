import { AxiosError, AxiosResponse, InternalAxiosRequestConfig } from "axios"
import { HEBREW_MONTHS } from "@/lib/analysis/months"
import { Grid, GridCell, GridRow, LineItemCategory, MonthLineItem, User } from "@/types"
import { DEMO_USER } from "./config"
import { DemoMonth, demoMonthName, demoMonths } from "./seed"

// Answers the app's API calls in the browser, with the same shapes the FastAPI backend
// returns. State lives in this module only, so a page refresh empties it again, unless the
// visitor asked for the sample data, which is remembered for the browser tab.

interface StoredMonth {
  id: string
  name: string
  order_index: number
  starting_balance: number
  ending_balance: number
  notes: string | null
  line_items: MonthLineItem[]
}

interface Store {
  months: StoredMonth[]
  grids: Grid[]
  users: User[]
  nextId: number
}

const DEMO_TAB_YEAR = 2026
const EMPTY_INCOME_ROWS = ["משכורת א'", "משכורת ב'"]
const CREATED_AT = "2025-01-01T09:00:00Z"
const SAMPLE_KEY = "demo-sample"
/** How many month tabs the sample fills, from January. */
export const SAMPLE_MONTHS = 3
export const SAMPLE_OWNER = "בר מוח"

/** Whether this browser tab asked for the sample data. */
export function isDemoSampleOn() {
  try {
    return sessionStorage.getItem(SAMPLE_KEY) === "on"
  } catch {
    return false
  }
}

/** Remembers the choice for the tab; the caller reloads so every page refetches. */
export function setDemoSample(on: boolean) {
  try {
    if (on) sessionStorage.setItem(SAMPLE_KEY, "on")
    else sessionStorage.removeItem(SAMPLE_KEY)
  } catch {
    // Storage blocked: the sample simply won't survive the reload.
  }
}

let store: Store | null = null

function newId(s: Store, prefix: string) {
  s.nextId += 1
  return `${prefix}-${s.nextId}`
}

function seedStore(withSample = isDemoSampleOn()): Store {
  const s: Store = { months: [], grids: [], users: [], nextId: 0 }
  const all = demoMonths()
  const year = all.filter((m) => m.year === DEMO_TAB_YEAR)

  // The demo starts empty so visitors enter their own numbers. Month tabs keep the row
  // names of the sample family (fixed rows they pay most months, the first five variable
  // rows) with every amount at zero. The analysis page's sample workbook keeps its numbers.
  const share = (names: string[]) => names.filter((n) => year.filter((m) => m.expenses.some((e) => e.source === n)).length >= year.length / 2)
  const sources = (section: "fixed" | "variable") =>
    Array.from(new Set(year.flatMap((m) => m.expenses.filter((e) => e.section === section).map((e) => e.source))))
  const fixedRows = share(sources("fixed"))
  const variableRows = sources("variable").slice(0, 5)

  // With the sample on, the first months carry the seeded family's numbers on the same rows.
  const sampled = (i: number): DemoMonth | null => (withSample && i < SAMPLE_MONTHS ? year[i] : null)

  s.months = year.map((m, i) => {
    const sample = sampled(i)
    const items: MonthLineItem[] = []
    const add = (category: LineItemCategory, source: string, amount = 0) =>
      items.push({ id: newId(s, "item"), category, source, amount, notes: null, order_index: items.length })
    EMPTY_INCOME_ROWS.forEach((source, k) => add("income", source, sample?.income[k]?.amount ?? 0))
    sample?.income.slice(EMPTY_INCOME_ROWS.length).forEach((x) => add("income", x.source, x.amount))
    const expense = (source: string) => sample?.expenses.find((e) => e.source === source)?.amount ?? 0
    fixedRows.forEach((source) => add("fixed_expense", source, expense(source)))
    variableRows.forEach((source) => add("variable_expense", source, expense(source)))
    return {
      id: newId(s, "month"),
      name: demoMonthName(m),
      order_index: i + 1,
      starting_balance: sample?.opening ?? 0,
      ending_balance: sample?.closing ?? 0,
      notes: sample && i === 0 ? `נתוני דוגמה של ${SAMPLE_OWNER}` : null,
      line_items: items,
    }
  })
  const tabTotals = (i: number) => {
    const items = s.months[i].line_items
    const total = (c: LineItemCategory) => items.filter((x) => x.category === c).reduce((a, x) => a + x.amount, 0)
    return { income: total("income"), expenses: total("fixed_expense") + total("variable_expense") }
  }
  const previousDecember = withSample ? all.find((m) => m.year === DEMO_TAB_YEAR - 1 && m.month === 12) ?? null : null
  // Grid rows and columns that start with the previous December, then January to December.
  const withOpening = (i: number) => (i === 0 ? previousDecember : sampled(i - 1))

  const grid = (key: string, title: string, columns: string[], rows: string[], value: (row: number, col: number) => number | null): Grid => {
    const g: Grid = {
      id: newId(s, "grid"),
      key,
      title,
      created_at: CREATED_AT,
      columns: columns.map((label, i) => ({ id: newId(s, "col"), label, order_index: i })),
      rows: [],
    }
    g.rows = rows.map((label, r) => {
      const row: GridRow = { id: newId(s, "row"), label, order_index: r, cells: [] }
      g.columns.forEach((col, c) => {
        const v = value(r, c)
        if (v !== null) row.cells.push({ id: newId(s, "cell"), row_id: row.id, column_id: col.id, value: v })
      })
      return row
    })
    return g
  }

  s.grids.push(
    grid(
      "monthly_balances",
      "יתרות חודשיות",
      ['עו"ש התחלתי (תחילת חודש)', 'עו"ש (סוף חודש)', "פיקדון", "השקעות"],
      ["דצמבר", ...HEBREW_MONTHS],
      (r, c) => {
        const m = withOpening(r)
        return m ? [m.opening, m.closing, m.deposit, m.investments[0] + m.investments[1]][c] : null
      }
    )
  )
  s.grids.push(
    grid("monthly_summary", "סיכום חודשי", ["חסכון חודשי", "הוצאות", "הכנסות"], HEBREW_MONTHS, (r, c) => {
      if (!sampled(r)) return null
      const t = tabTotals(r)
      return Math.round([t.income - t.expenses, t.expenses, t.income][c] * 100) / 100
    })
  )

  const houseRows: [string, string][] = [
    ['שכ"ד', "שכר דירה / משכנתא"],
    ["ועד", "ועד בית"],
    ["חשמל", "חשמל"],
    ["ארנונה", "ארנונה"],
    ["גז", "גז"],
    ["מים", "מים"],
    ["אינטרנט", "אינטרנט"],
  ]
  s.grids.push(
    grid("fixed_expenses", "הוצאות קבועות", ["דצמבר", ...HEBREW_MONTHS], houseRows.map(([label]) => label), (r, c) =>
      withOpening(c)?.expenses.find((e) => e.source === houseRows[r][1])?.amount ?? null
    )
  )

  s.users = [
    DEMO_USER,
    { id: "user-2", name: "דנה לוי", email: "dana@smart-budget.example", role: "user", is_active: true, created_at: "2025-01-03T10:12:00Z", household_name: DEMO_USER.household_name },
    { id: "user-3", name: "יואב לוי", email: "yoav@smart-budget.example", role: "user", is_active: true, created_at: "2025-01-03T10:20:00Z", household_name: DEMO_USER.household_name },
    { id: "user-4", name: "רועי מזרחי", email: "roi@smart-budget.example", role: "user", is_active: false, created_at: "2025-06-18T16:45:00Z", household_name: "משפחת מזרחי" },
  ]
  if (withSample) {
    s.users.push({ id: "user-sample", name: SAMPLE_OWNER, email: "bar@smart-budget.example", role: "user", is_active: true, created_at: "2025-12-01T08:00:00Z", household_name: DEMO_USER.household_name })
  }
  return s
}

function getStore() {
  if (!store) store = seedStore()
  return store
}

/** Drops the in-memory data; the next request rebuilds it, with or without the sample. */
export function resetDemoStore(withSample?: boolean) {
  store = withSample === undefined ? null : seedStore(withSample)
}

function monthRead(m: StoredMonth) {
  const sum = (category: LineItemCategory) =>
    m.line_items.filter((i) => i.category === category).reduce((a, i) => a + i.amount, 0)
  const income = sum("income")
  const fixed = sum("fixed_expense")
  const variable = sum("variable_expense")
  return {
    ...m,
    line_items: [...m.line_items].sort((a, b) => a.order_index - b.order_index),
    total_income: income,
    total_fixed_expenses: fixed,
    total_variable_expenses: variable,
    total_expenses: fixed + variable,
    balance: income - fixed - variable,
  }
}

class HttpError extends Error {
  constructor(public status: number, public detail: string) {
    super(detail)
  }
}

const notFound = (what: string) => new HttpError(404, `${what} not found`)

type Handler = (params: string[], body: any) => unknown

const routes: [string, RegExp, Handler][] = [
  ["post", /^\/auth\/login$/, () => ({ access_token: "demo-token", token_type: "bearer" })],
  ["post", /^\/auth\/register$/, (_, body) => {
    const s = getStore()
    if (s.users.some((u) => u.email === body.email)) throw new HttpError(400, "Email already registered")
    const user: User = {
      id: newId(s, "user"),
      name: body.name,
      email: body.email,
      role: "user",
      is_active: true,
      created_at: new Date().toISOString(),
      household_name: body.household_name ?? DEMO_USER.household_name,
    }
    s.users.push(user)
    return user
  }],
  ["get", /^\/auth\/me$/, () => DEMO_USER],

  ["get", /^\/users$/, () => getStore().users],
  ["get", /^\/users\/([^/]+)$/, ([id]) => getStore().users.find((u) => u.id === id) ?? (() => { throw notFound("User") })()],
  ["patch", /^\/users\/([^/]+)$/, ([id], body) => {
    const user = getStore().users.find((u) => u.id === id)
    if (!user) throw notFound("User")
    Object.assign(user, body)
    return user
  }],
  ["delete", /^\/users\/([^/]+)$/, ([id]) => {
    const s = getStore()
    if (id === DEMO_USER.id) throw new HttpError(400, "Cannot delete yourself")
    s.users = s.users.filter((u) => u.id !== id)
    return null
  }],
  ["get", /^\/stats\/overview$/, () => {
    const users = getStore().users
    return {
      total_users: users.length,
      active_users: users.filter((u) => u.is_active).length,
      admin_count: users.filter((u) => u.role === "admin").length,
      new_this_month: 0,
    }
  }],

  ["get", /^\/grids\/([^/]+)$/, ([key]) => findGrid(key)],
  ["post", /^\/grids\/([^/]+)\/columns$/, ([key], body) => {
    const g = findGrid(key)
    const column = { id: newId(getStore(), "col"), label: body.label, order_index: g.columns.length }
    g.columns.push(column)
    return column
  }],
  ["post", /^\/grids\/([^/]+)\/rows$/, ([key], body) => {
    const g = findGrid(key)
    const row: GridRow = { id: newId(getStore(), "row"), label: body.label, order_index: g.rows.length, cells: [] }
    g.rows.push(row)
    return row
  }],
  ["delete", /^\/grids\/([^/]+)\/columns\/([^/]+)$/, ([key, columnId]) => {
    const g = findGrid(key)
    if (!g.columns.some((c) => c.id === columnId)) throw notFound("Column")
    g.columns = g.columns.filter((c) => c.id !== columnId)
    g.rows.forEach((r) => (r.cells = r.cells.filter((c) => c.column_id !== columnId)))
    return null
  }],
  ["delete", /^\/grids\/([^/]+)\/rows\/([^/]+)$/, ([key, rowId]) => {
    const g = findGrid(key)
    if (!g.rows.some((r) => r.id === rowId)) throw notFound("Row")
    g.rows = g.rows.filter((r) => r.id !== rowId)
    return null
  }],
  ["put", /^\/grids\/([^/]+)\/cells$/, ([key], body) => {
    const g = findGrid(key)
    const row = g.rows.find((r) => r.id === body.row_id)
    if (!row || !g.columns.some((c) => c.id === body.column_id)) {
      throw new HttpError(400, "row_id/column_id do not belong to this grid")
    }
    let cell = row.cells.find((c) => c.column_id === body.column_id)
    if (!cell) {
      cell = { id: newId(getStore(), "cell"), row_id: row.id, column_id: body.column_id, value: body.value } as GridCell
      row.cells.push(cell)
    } else {
      cell.value = body.value
    }
    return cell
  }],

  ["get", /^\/months$/, () =>
    [...getStore().months].sort((a, b) => a.order_index - b.order_index).map(({ id, name, order_index }) => ({ id, name, order_index }))],
  ["post", /^\/months$/, (_, body) => {
    const s = getStore()
    // Like the backend: a new tab copies the first month's rows with the amounts reset.
    const first = s.months.find((m) => m.order_index === 1)
    const month: StoredMonth = {
      id: newId(s, "month"),
      name: body.name,
      order_index: Math.max(0, ...s.months.map((m) => m.order_index)) + 1,
      starting_balance: 0,
      ending_balance: 0,
      notes: null,
      line_items: (first?.line_items ?? []).map((i) => ({ ...i, id: newId(s, "item"), amount: 0 })),
    }
    s.months.push(month)
    return monthRead(month)
  }],
  ["get", /^\/months\/([^/]+)$/, ([id]) => monthRead(findMonth(id))],
  ["patch", /^\/months\/([^/]+)$/, ([id], body) => {
    const month = findMonth(id)
    Object.assign(month, body)
    return monthRead(month)
  }],
  ["delete", /^\/months\/([^/]+)$/, ([id]) => {
    const s = getStore()
    findMonth(id)
    s.months = s.months.filter((m) => m.id !== id)
    return null
  }],
  ["post", /^\/months\/([^/]+)\/line-items$/, ([id], body) => {
    const month = findMonth(id)
    const item: MonthLineItem = {
      id: newId(getStore(), "item"),
      category: body.category,
      source: body.source,
      amount: body.amount ?? 0,
      notes: body.notes ?? null,
      order_index: Math.max(-1, ...month.line_items.map((i) => i.order_index)) + 1,
    }
    month.line_items.push(item)
    return item
  }],
  ["patch", /^\/months\/([^/]+)\/line-items\/([^/]+)$/, ([id, itemId], body) => {
    const item = findMonth(id).line_items.find((i) => i.id === itemId)
    if (!item) throw notFound("Line item")
    Object.assign(item, body)
    return item
  }],
  ["delete", /^\/months\/([^/]+)\/line-items\/([^/]+)$/, ([id, itemId]) => {
    const month = findMonth(id)
    if (!month.line_items.some((i) => i.id === itemId)) throw notFound("Line item")
    month.line_items = month.line_items.filter((i) => i.id !== itemId)
    return null
  }],
]

function findGrid(key: string) {
  const g = getStore().grids.find((x) => x.key === key)
  if (!g) throw notFound("Grid")
  return g
}

function findMonth(id: string) {
  const m = getStore().months.find((x) => x.id === id)
  if (!m) throw notFound("Month")
  return m
}

/** Runs one API call against the in-memory store. Returns [status, body]. */
export function handleDemoRequest(method: string, url: string, body?: unknown): [number, unknown] {
  const path = url.replace(/^https?:\/\/[^/]+/, "").split("?")[0].replace(/\/+$/, "") || "/"
  for (const [m, pattern, handler] of routes) {
    const match = m === method.toLowerCase() ? pattern.exec(path) : null
    if (!match) continue
    try {
      const result = handler(match.slice(1).map(decodeURIComponent), body)
      // Hand out copies, so a component holding a response can't change the store by accident.
      return result === null ? [204, null] : [200, structuredClone(result)]
    } catch (e) {
      if (e instanceof HttpError) return [e.status, { detail: e.detail }]
      throw e
    }
  }
  return [404, { detail: "Not Found" }]
}

/** Axios adapter that serves every request from the demo store. */
export async function demoAdapter(config: InternalAxiosRequestConfig): Promise<AxiosResponse> {
  const body = typeof config.data === "string" && config.data ? JSON.parse(config.data) : config.data
  const [status, data] = handleDemoRequest(config.method ?? "get", config.url ?? "", body)
  const response: AxiosResponse = { data, status, statusText: String(status), headers: {}, config }
  if (status >= 400) {
    throw new AxiosError(`Request failed with status code ${status}`, AxiosError.ERR_BAD_REQUEST, config, null, response)
  }
  return response
}
