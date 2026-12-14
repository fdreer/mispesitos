"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import dynamic from "next/dynamic"
import { usePathname, useSearchParams } from "next/navigation"

import type { IsoDate } from "@/lib/dates"
import { defaultQuickAddKind, QUICK_ADD_EVENT } from "@/lib/mobile-nav"
import { loadQuickAddData } from "@/server/actions/quick-add"
import type { CardOption, DescriptionSuggestion } from "@/server/card-queries"
import type { Category, TagSummary } from "@/server/queries"

const QuickAddSheetContent = dynamic(
  () => import("@/components/quick-add-sheet-content").then((m) => m.QuickAddSheetContent),
  { ssr: false },
)

export type QuickAddData = {
  expenseCategories: Category[]
  incomeCategories: Category[]
  tags: TagSummary[]
  cards: CardOption[]
  expenseSuggestions: DescriptionSuggestion[]
  incomeSuggestions: DescriptionSuggestion[]
  today: IsoDate
}

/**
 * El alta rápida del botón "+" móvil. Se abre con el evento global
 * (`openQuickAddSheet`) y recién ahí carga el chunk del formulario y pide sus
 * catálogos: la primera vez muestra un esqueleto; las siguientes, lo que ya
 * tenía mientras lo refresca (así una categoría o tarjeta nueva aparece sin
 * recargar la página).
 */
export function QuickAddSheet() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const search = searchParams?.toString() ?? ""
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<"income" | "expense">(() => defaultQuickAddKind(pathname, search))
  const [data, setData] = useState<QuickAddData | null>(null)
  const [failed, setFailed] = useState(false)
  const loading = useRef(false)

  const refresh = useCallback(async () => {
    if (loading.current) return
    loading.current = true
    setFailed(false)
    try {
      setData(await loadQuickAddData())
    } catch {
      setFailed(true)
    } finally {
      loading.current = false
    }
  }, [])

  useEffect(() => {
    function handleOpen(event: Event) {
      const detailKind = (event as CustomEvent<{ kind?: "income" | "expense" }> | undefined)?.detail
        ?.kind
      setKind(detailKind ?? defaultQuickAddKind(pathname, search))
      setOpen(true)
      void refresh()
    }
    window.addEventListener(QUICK_ADD_EVENT, handleOpen)
    return () => window.removeEventListener(QUICK_ADD_EVENT, handleOpen)
  }, [pathname, search, refresh])

  if (!open) return null

  return (
    <QuickAddSheetContent
      open={open}
      onOpenChange={setOpen}
      kind={kind}
      onKindChange={setKind}
      data={data}
      failed={failed}
      onRetry={() => void refresh()}
    />
  )
}
