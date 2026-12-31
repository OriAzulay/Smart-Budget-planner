import { SessionProvider } from "next-auth/react"
import { Sidebar } from "@/components/layout/Sidebar"
import { Topbar } from "@/components/layout/Topbar"
import { DemoBanner } from "@/components/demo/DemoBanner"
import { DemoTour } from "@/components/tour/DemoTour"

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex-1 min-w-0 flex flex-col">
        <DemoBanner />
        <Topbar />
        <main className="flex-1 overflow-auto p-6">
          {children}
        </main>
      </div>
      <DemoTour />
    </div>
  )
}
