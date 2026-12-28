"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { authApi } from "@/lib/api"

// The backend enforces the same minimum; this only gives an earlier message.
const MIN_PASSWORD_LENGTH = 12

const FIELDS = [
  { key: "name", label: "שם מלא", type: "text" },
  { key: "email", label: "אימייל", type: "email" },
  { key: "password", label: `סיסמה (לפחות ${MIN_PASSWORD_LENGTH} תווים)`, type: "password" },
  { key: "confirmPassword", label: "אימות סיסמה", type: "password" },
] as const

function errorMessage(status?: number, detail?: unknown) {
  if (status === 401 || status === 403) return "רק מנהל יכול להוסיף משתמשים."
  if (detail === "Email already registered") return "כבר קיים משתמש עם האימייל הזה."
  return "הוספת המשתמש נכשלה. בדקו את הפרטים ונסו שוב."
}

export default function NewUserPage() {
  const router = useRouter()
  const [formData, setFormData] = useState({ name: "", email: "", password: "", confirmPassword: "" })
  const [separate, setSeparate] = useState(false)
  const [householdName, setHouseholdName] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError("")

    if (formData.password.length < MIN_PASSWORD_LENGTH) {
      setError(`הסיסמה צריכה לכלול לפחות ${MIN_PASSWORD_LENGTH} תווים.`)
      return
    }
    if (formData.password !== formData.confirmPassword) {
      setError("הסיסמאות לא זהות.")
      return
    }

    const household = householdName.trim()
    if (separate && !household) {
      setError("צריך לתת שם למשק הבית החדש.")
      return
    }

    setLoading(true)
    try {
      await authApi.register({
        name: formData.name,
        email: formData.email,
        password: formData.password,
        ...(separate && { household_name: household }),
      })
      router.push("/users")
    } catch (err: any) {
      setError(errorMessage(err?.response?.status, err?.response?.data?.detail))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div dir="rtl" className="space-y-6 max-w-md">
      <h1 className="text-3xl font-bold text-foreground">הוספת משתמש</h1>
      <Card>
        <CardContent className="pt-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div role="alert" className="bg-expense/10 border border-expense/30 text-expense px-4 py-3 rounded-md text-sm">
                {error}
              </div>
            )}
            {FIELDS.map(({ key, label, type }) => (
              <div key={key}>
                <label htmlFor={key} className="block text-sm font-medium text-foreground/80 mb-1">
                  {label}
                </label>
                <Input
                  id={key}
                  type={type}
                  autoComplete={type === "password" ? "new-password" : "off"}
                  value={formData[key]}
                  onChange={(e) => setFormData({ ...formData, [key]: e.target.value })}
                  required
                  disabled={loading}
                />
              </div>
            ))}
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm font-medium text-foreground/80">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primary"
                  checked={separate}
                  onChange={(e) => setSeparate(e.target.checked)}
                  aria-describedby="household-hint"
                  disabled={loading}
                />
                משק בית נפרד
              </label>
              <p id="household-hint" className="text-sm text-muted-foreground">
                {separate
                  ? "המשתמש יתחיל תקציב חדש וריק, ולא יראה את התקציב שלכם."
                  : "המשתמש יצטרף למשק הבית שלכם, ויוכל לראות ולערוך את כל התקציב."}
              </p>
              {separate && (
                <div>
                  <label htmlFor="householdName" className="block text-sm font-medium text-foreground/80 mb-1">
                    שם משק הבית
                  </label>
                  <Input
                    id="householdName"
                    value={householdName}
                    onChange={(e) => setHouseholdName(e.target.value)}
                    maxLength={255}
                    required
                    disabled={loading}
                  />
                </div>
              )}
            </div>
            <div className="flex items-center gap-4">
              <Button type="submit" disabled={loading}>
                {loading ? "מוסיף..." : "הוספה"}
              </Button>
              <Link href="/users" className="text-sm text-muted-foreground hover:underline">
                ביטול
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
