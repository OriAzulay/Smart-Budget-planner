// The public demo runs without the backend: the API is answered in the browser from
// fictional data, and nothing a visitor changes survives a page refresh.
export const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "true"

export const DEMO_USER = {
  id: "demo-user",
  name: "משתמש דמו",
  email: "demo@smart-budget.example",
  role: "admin" as const,
  is_active: true,
  created_at: "2025-01-01T09:00:00Z",
  household_name: "משפחת לוי",
}
