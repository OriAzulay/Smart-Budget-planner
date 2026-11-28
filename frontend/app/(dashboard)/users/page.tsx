"use client"

import { UsersTable } from "@/components/dashboard/UsersTable"

export default function UsersPage() {
  return (
    <div dir="rtl" className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">ניהול משתמשים</h1>
        <p className="text-foreground/80 mt-1">צפייה במשתמשי המערכת, בתפקידים ובסטטוס שלהם.</p>
      </div>

      <UsersTable />
    </div>
  )
}
