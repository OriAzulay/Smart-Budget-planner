"use client"

import Link from "next/link"
import { UserPlus } from "lucide-react"
import { UsersTable } from "@/components/dashboard/UsersTable"

export default function UsersPage() {
  return (
    <div dir="rtl" className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
        <h1 className="text-3xl font-bold text-foreground">ניהול משתמשים</h1>
        <p className="text-foreground/80 mt-1">צפייה במשתמשי המערכת, בתפקידים ובסטטוס שלהם.</p>
        </div>
        <Link
          href="/users/new"
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
        >
          <UserPlus className="w-4 h-4" />
          הוספת משתמש
        </Link>
      </div>

      <div data-tour="users-table">
        <UsersTable />
      </div>
    </div>
  )
}
