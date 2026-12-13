import { Suspense } from "react"

import { AppHeader } from "@/components/app-header"
import { AppSidebar } from "@/components/app-sidebar"
import { QuickAddSheet } from "@/components/quick-add-sheet"
import { requireSettings } from "@/server/session"

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireSettings()

  return (
    <div className="min-h-dvh lg:flex">
      <AppSidebar />
      {/* Pide sus catálogos al abrirse: el layout no consulta nada para ella. */}
      <Suspense fallback={null}>
        <QuickAddSheet />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader />
        <main className="min-w-0 flex-1 px-4 pt-[calc(4.25rem+env(safe-area-inset-top))] pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-[calc(4.75rem+env(safe-area-inset-top))] lg:pt-7 lg:pb-8">
          <div className="mx-auto max-w-[1200px]">{children}</div>
        </main>
      </div>
    </div>
  )
}
