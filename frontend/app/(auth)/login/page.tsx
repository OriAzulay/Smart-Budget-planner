"use client"

import { useEffect, useRef, useState } from "react"
import { signIn } from "next-auth/react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { DEMO_MODE } from "@/lib/demo/config"

// DEV TOGGLE: set NEXT_PUBLIC_SKIP_LOGIN=false in frontend/.env.local to restore
// the normal login screen. While true, this page auto-signs-in as the seeded
// admin user instead of showing the form.
const SKIP_LOGIN = process.env.NEXT_PUBLIC_SKIP_LOGIN === "true" || DEMO_MODE

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError("")
    setLoading(true)

    try {
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      })

      if (result?.error) {
        setError(result.error)
      } else if (result?.ok) {
        router.push("/dashboard")
      }
    } catch (err) {
      setError("An error occurred. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  // Strict mode runs effects twice in development; a second sign-in would fail its CSRF check.
  const autoSignInStarted = useRef(false)

  useEffect(() => {
    if (!SKIP_LOGIN || autoSignInStarted.current) return
    autoSignInStarted.current = true
    signIn("credentials", {
      email: DEMO_MODE ? "demo@smart-budget.example" : "admin@admin.com",
      password: DEMO_MODE ? "demo" : "admin123",
      // A full redirect, so the server-side session check sees the new cookie right away.
      redirectTo: "/dashboard",
    })
  }, [])

  if (SKIP_LOGIN) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <p className="text-muted-foreground text-sm">
          {DEMO_MODE ? "נכנסים לגרסת הדמו..." : "מתחבר אוטומטית (מצב פיתוח)..."}
        </p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">Login</CardTitle>
          <p className="text-sm text-foreground/80 mt-2">
            Welcome to Dashboard Platform
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="bg-expense/10 border border-expense/30 text-expense px-4 py-3 rounded-md text-sm">
                {error}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-foreground/80 mb-1">
                Email
              </label>
              <Input
                type="email"
                placeholder="your@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={loading}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground/80 mb-1">
                Password
              </label>
              <Input
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={loading}
              />
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={loading}
            >
              {loading ? "Signing in..." : "Sign In"}
            </Button>
          </form>

          <p className="text-sm text-foreground/80 text-center mt-4">
            Don't have an account?{" "}
            <Link href="/register" className="text-primary hover:underline">
              Register here
            </Link>
          </p>

          <div className="mt-6 pt-6 border-t border-border">
            <p className="text-xs text-muted-foreground text-center mb-2">
              Demo credentials:
            </p>
            <p className="text-xs text-foreground/80 text-center">
              Email: admin@example.com
              <br />
              Password: password123
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
