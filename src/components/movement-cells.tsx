"use client"

import { useMemo, useOptimistic, useRef, useState, useTransition, type ReactNode } from "react"
import Link from "next/link"
import { es } from "date-fns/locale/es"
import { CalendarIcon, Check, CreditCard, Plus, Tag, Undo2, X } from "lucide-react"
import { toast } from "sonner"

import { CategoryBadge } from "@/components/category-badge"
import { markInstallmentPaid, paidWord } from "@/components/installment-toasts"
import { StatusBadge } from "@/components/status-badge"
import { TagBadge, TagBadges } from "@/components/tag-badges"
import { Calendar } from "@/components/ui/calendar"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { formatPeriod } from "@/lib/cards"
import { selectorGroups, type CategoryLabel } from "@/lib/category-tree"
import { playSound } from "@/lib/click-sound"
import { dateToIso, formatIsoForDisplay, isoToDate, type IsoDate } from "@/lib/dates"
import { formatShortDate } from "@/lib/installments"
import { formatAmountInput, formatMoney, formatSignedMoney, parseAmountToCents } from "@/lib/money"
import { assertCurrency } from "@/lib/movement-asserts"
import type { ColumnId } from "@/lib/movement-columns"
import {
  effectiveInstallmentDate,
  installmentStatus,
  pluralize,
} from "@/lib/movement-list-view"
import { summarizeMovementStatus, type MovementStatus } from "@/lib/movement-status"
import { MAX_TAGS_PER_MOVEMENT, normalizeTagName } from "@/lib/schemas"
import { cn } from "@/lib/utils"
import {
  patchMovement,
  setInstallmentPaid,
  type MovementPatch,
} from "@/server/actions/movements"
import type { Category, MovementInstallmentItem, TagSummary } from "@/server/queries"

const VARIAS_CUOTAS_HINT = "Editá desde el detalle para recalcular cuotas"

const EDITABLE_TRIGGER =
  "-mx-1.5 inline-flex max-w-full min-w-0 cursor-pointer items-center rounded-md px-1.5 py-0.5 transition-colors hover:bg-foreground/[0.04] focus-visible:outline-2 focus-visible:outline-ring data-popup-open:bg-foreground/[0.06] disabled:cursor-default disabled:opacity-60"

export function MovementStatusBadge({
  status,
  pendingCount,
  overdueCount,
}: ReturnType<typeof summarizeMovementStatus>) {
  if (status === "overdue") {
    return (
      <StatusBadge status="overdue">
        {pluralize(overdueCount, "vencida", "vencidas")}
      </StatusBadge>
    )
  }
  if (status === "pending") {
    return (
      <StatusBadge status="pending">
        {pluralize(pendingCount, "pendiente", "pendientes")}
      </StatusBadge>
    )
  }
  return <StatusBadge status="paid">Pagado</StatusBadge>
}

export function InstallmentStatusBadge({
  status,
  kind,
}: {
  status: MovementStatus
  kind: "income" | "expense"
}) {
  if (status === "overdue") return <StatusBadge status="overdue">Vencida</StatusBadge>
  if (status === "pending") return <StatusBadge status="pending">Pendiente</StatusBadge>
  return <StatusBadge status="paid">{kind === "income" ? "Cobrada" : "Pagada"}</StatusBadge>
}

function CardLabel({ name }: { name: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1 text-[11px] leading-tight text-muted-foreground">
      <CreditCard className="size-3 shrink-0" aria-hidden />
      <span className="truncate">{name}</span>
    </span>
  )
}

/**
 * Corta el click y el teclado para que editar una celda no abra el modal de
 * detalle de la fila.
 */
function StopRowClick({ children }: { children: ReactNode }) {
  return (
    <span
      className="inline-flex max-w-full min-w-0"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {children}
    </span>
  )
}

async function savePatch(
  item: MovementInstallmentItem,
  patch: MovementPatch,
  undo: MovementPatch,
  label: string,
  descriptionOverride?: string,
): Promise<boolean> {
  const result = await patchMovement(item.movementId, patch)
  if (!result.ok) {
    toast.error(result.message)
    return false
  }
  toast.success(label, {
    description: descriptionOverride ?? item.description,
    action: {
      label: "Deshacer",
      onClick: () =>
        void patchMovement(item.movementId, undo).then((r) => {
          if (r.ok) {
            playSound("cancel")
            toast("Cambio deshecho")
          } else {
            toast.error(r.message)
          }
        }),
    },
  })
  return true
}

// --- Categoría ---------------------------------------------------------------

function CategoryPopoverBody({
  categories,
  kind,
  categoryLabel,
  currentCategoryId,
  keepId,
  query,
  onQueryChange,
  onChoose,
}: {
  categories: Category[]
  kind: string
  categoryLabel: Map<string, CategoryLabel>
  currentCategoryId: string | null
  keepId: string | null
  query: string
  onQueryChange: (next: string) => void
  onChoose: (id: string) => void
}) {
  const compatible = useMemo(
    () => categories.filter((c) => c.kind === kind),
    [categories, kind],
  )
  const groups = useMemo(
    () => selectorGroups(compatible, { keepId, query }),
    [compatible, keepId, query],
  )

  function option(c: Category, nested: boolean) {
    const l = categoryLabel.get(c.id)
    const selected = c.id === currentCategoryId
    return (
      <button
        key={c.id}
        type="button"
        role="option"
        aria-selected={selected}
        onClick={() => onChoose(c.id)}
        className={cn(
          "flex w-full cursor-pointer items-center justify-between gap-2 rounded-md py-1.5 pr-1.5 text-left text-sm hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:outline-none",
          nested ? "pl-5" : "pl-1.5",
        )}
      >
        <CategoryBadge name={c.name} hue={l?.hue} />
        {selected && <Check className="size-3.5 shrink-0 text-primary" aria-hidden />}
      </button>
    )
  }

  return (
    <>
      <Input
        autoFocus
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return
            e.preventDefault()
            const first = groups.flatMap((g) => (g.type === "leaf" ? [g.category] : g.options))[0]
            if (first) onChoose(first.id)
          }
        }}
        placeholder="Buscar categoría..."
        aria-label="Buscar categoría"
        className="mb-2 h-8"
      />
      <div role="listbox" aria-label="Categorías" className="max-h-64 space-y-0.5 overflow-y-auto">
        {groups.length === 0 && (
          <p className="py-4 text-center text-xs text-muted-foreground">Sin categorías.</p>
        )}
        {groups.map((g) =>
          g.type === "leaf" ? (
            option(g.category, false)
          ) : (
            <div key={g.parent.id} role="group" aria-label={g.parent.name}>
              <p className="px-1.5 pt-1.5 pb-0.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                {g.parent.name}
              </p>
              {g.options.map((c) => option(c, true))}
            </div>
          ),
        )}
      </div>
    </>
  )
}

function CategoryCell({
  item,
  categories,
  categoryLabel,
}: {
  item: MovementInstallmentItem
  categories: Category[]
  categoryLabel: Map<string, CategoryLabel>
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [pending, startTransition] = useTransition()
  const [categoryId, setOptimistic] = useOptimistic(item.categoryId)
  const label = categoryId ? categoryLabel.get(categoryId) : undefined

  function choose(id: string) {
    setOpen(false)
    setQuery("")
    if (id === item.categoryId) return
    const previous = item.categoryId
    const toastDesc =
      item.totalInstallments > 1
        ? `${item.description} · Aplicado a las ${item.totalInstallments} cuotas`
        : item.description
    startTransition(async () => {
      setOptimistic(id)
      await savePatch(
        item,
        { categoryId: id },
        previous ? { categoryId: previous } : { categoryId: id },
        "Categoría cambiada",
        toastDesc,
      )
    })
  }

  return (
    <StopRowClick>
      <Popover
        open={open}
        onOpenChange={(o) => {
          setOpen(o)
          if (!o) setQuery("")
        }}
      >
        <PopoverTrigger
          render={
            <button
              type="button"
              disabled={pending}
              aria-label={`Cambiar categoría de ${item.description}`}
              className={EDITABLE_TRIGGER}
            />
          }
        >
          {label ? (
            <CategoryBadge name={label.name} hue={label.hue} />
          ) : (
            <span className="text-muted-foreground">—</span>
          )}
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 p-2">
          {open && (
            <CategoryPopoverBody
              categories={categories}
              kind={item.kind}
              categoryLabel={categoryLabel}
              currentCategoryId={categoryId}
              keepId={item.categoryId}
              query={query}
              onQueryChange={setQuery}
              onChoose={choose}
            />
          )}
        </PopoverContent>
      </Popover>
    </StopRowClick>
  )
}

// --- Fecha de operación ------------------------------------------------------

function DateCell({ item }: { item: MovementInstallmentItem }) {
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()
  const [date, setOptimistic] = useOptimistic(item.date)
  const editable = item.totalInstallments === 1
  const sameAsEffective = date === effectiveInstallmentDate(item)
  const toneClass = sameAsEffective ? "text-muted-foreground/55" : "text-muted-foreground"

  if (!editable) {
    return (
      <span title={VARIAS_CUOTAS_HINT} className={cn("tabular-nums", toneClass)}>
        {formatIsoForDisplay(date)}
      </span>
    )
  }

  function choose(d: Date | undefined) {
    if (!d) return
    setOpen(false)
    const next = dateToIso(d)
    if (next === item.date) return
    const previous = item.date
    startTransition(async () => {
      setOptimistic(next)
      await savePatch(item, { date: next }, { date: previous }, "Fecha cambiada")
    })
  }

  return (
    <StopRowClick>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <button
              type="button"
              disabled={pending}
              aria-label={`Cambiar fecha de ${item.description}`}
              className={cn(EDITABLE_TRIGGER, "tabular-nums", toneClass)}
            />
          }
        >
          {formatIsoForDisplay(date)}
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-0">
          {open && (
            <Calendar
              mode="single"
              locale={es}
              selected={isoToDate(date)}
              defaultMonth={isoToDate(date)}
              onSelect={choose}
            />
          )}
        </PopoverContent>
      </Popover>
    </StopRowClick>
  )
}

// --- Fecha de pago / vencimiento ---------------------------------------------

function EffectiveDateCell({
  item,
  today,
}: {
  item: MovementInstallmentItem
  today: IsoDate
}) {
  const status = installmentStatus(item, today)
  if (status === "paid") {
    return (
      <span className="text-xs text-foreground tabular-nums">
        {formatIsoForDisplay(item.paidDate ?? item.dueDate)}
      </span>
    )
  }
  if (status === "overdue") {
    return (
      <span className="text-xs font-medium text-coral-red tabular-nums">
        Venció {formatIsoForDisplay(item.dueDate)}
      </span>
    )
  }
  return (
    <span className="text-xs text-muted-foreground tabular-nums">
      {formatIsoForDisplay(item.dueDate)}
    </span>
  )
}

// --- Importe -----------------------------------------------------------------

function centsToInput(cents: number): string {
  return formatAmountInput((cents / 100).toFixed(2).replace(".", ","))
}

function AmountCell({
  item,
  kind,
  showSign = false,
}: {
  item: MovementInstallmentItem
  kind: "income" | "expense"
  showSign?: boolean
}) {
  const currency = assertCurrency(item.currency)
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState("")
  const [error, setError] = useState(false)
  const [pending, startTransition] = useTransition()
  const [amount, setOptimistic] = useOptimistic(item.amountCents)
  const done = useRef(false)
  const editable = item.totalInstallments === 1
  const formatted = showSign
    ? formatSignedMoney(amount, currency, kind === "income" ? "+" : "-", 2)
    : formatMoney(amount, currency)
  const amountClass = showSign && kind === "income" ? "text-pulse-green" : "text-paper"

  if (!editable) {
    return (
      <span title={VARIAS_CUOTAS_HINT} className={amountClass}>
        {formatted}
      </span>
    )
  }

  function start() {
    done.current = false
    setText(centsToInput(item.amountCents))
    setError(false)
    setEditing(true)
  }

  function commit() {
    if (done.current) return
    const cents = parseAmountToCents(text)
    if (cents === null || cents <= 0) {
      setError(true)
      return
    }
    done.current = true
    setEditing(false)
    if (cents === item.amountCents) return
    const previous = item.amountCents
    startTransition(async () => {
      setOptimistic(cents)
      await savePatch(item, { amountCents: cents }, { amountCents: previous }, "Importe cambiado")
    })
  }

  function cancel() {
    done.current = true
    setEditing(false)
  }

  if (editing) {
    return (
      <StopRowClick>
        <Input
          autoFocus
          inputMode="decimal"
          aria-label={`Importe de ${item.description}`}
          aria-invalid={error || undefined}
          value={text}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            setError(false)
            setText((prev) => formatAmountInput(e.target.value, prev))
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return
              e.preventDefault()
              commit()
            } else if (e.key === "Escape") {
              e.preventDefault()
              cancel()
            }
          }}
          onBlur={() => {
            if (!done.current) {
              const cents = parseAmountToCents(text)
              if (cents === null || cents <= 0) cancel()
              else commit()
            }
          }}
          className="h-7 w-32 text-right tabular-nums"
        />
      </StopRowClick>
    )
  }

  return (
    <StopRowClick>
      <button
        type="button"
        disabled={pending}
        onClick={start}
        aria-label={`Cambiar importe de ${item.description}`}
        className={cn(EDITABLE_TRIGGER, "tabular-nums", amountClass)}
      >
        {formatted}
      </button>
    </StopRowClick>
  )
}

// --- Estado (una cuota) ------------------------------------------------------

function MenuButton({
  onClick,
  disabled,
  children,
}: {
  onClick: () => void
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:outline-none disabled:opacity-50 [&_svg]:size-3.5 [&_svg]:text-muted-foreground"
    >
      {children}
    </button>
  )
}

function StatusPopoverBody({
  item,
  kind,
  today,
  paid,
  paidDate,
  view,
  pending,
  onSetView,
  onClose,
  onMark,
  onUnmark,
}: {
  item: MovementInstallmentItem
  kind: "income" | "expense"
  today: IsoDate
  paid: boolean
  paidDate: IsoDate | null
  view: "menu" | "calendar"
  pending: boolean
  onSetView: (view: "menu" | "calendar") => void
  onClose: () => void
  onMark: (date?: IsoDate) => void
  onUnmark: () => void
}) {
  const word = paidWord(kind)

  if (item.creditCardId) {
    return (
      <div className="space-y-0.5">
        <p className="px-2 pt-1 pb-1.5 text-xs text-muted-foreground">
          Las cuotas de tarjeta se pagan con el resumen.
        </p>
        {item.statementPeriod && (
          <Link
            href={`/tarjetas/${item.creditCardId}?periodo=${item.statementPeriod}`}
            onClick={onClose}
            className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent/60"
          >
            <CreditCard className="size-3.5 text-muted-foreground" aria-hidden />
            Resumen {formatPeriod(item.statementPeriod)}
          </Link>
        )}
      </div>
    )
  }

  if (view === "calendar") {
    return (
      <div>
        <p className="px-3 pt-3 text-xs text-muted-foreground">
          ¿Qué día {kind === "income" ? "la cobraste" : "la pagaste"}?
        </p>
        <Calendar
          mode="single"
          locale={es}
          defaultMonth={isoToDate(today)}
          disabled={{ after: isoToDate(today) }}
          onSelect={(d) => d && onMark(dateToIso(d))}
        />
      </div>
    )
  }

  if (paid) {
    return (
      <div className="space-y-0.5">
        <p className="px-2 pt-1 pb-1.5 text-xs text-muted-foreground">
          {word}
          {paidDate && ` · ${formatShortDate(paidDate, today)}`}
        </p>
        <MenuButton onClick={onUnmark} disabled={pending}>
          <Undo2 aria-hidden />
          Desmarcar
        </MenuButton>
      </div>
    )
  }

  return (
    <div className="space-y-0.5">
      <MenuButton onClick={() => onMark()} disabled={pending}>
        <Check aria-hidden />
        {kind === "income" ? "Marcar cobrada hoy" : "Marcar pagada hoy"}
      </MenuButton>
      <MenuButton onClick={() => onSetView("calendar")} disabled={pending}>
        <CalendarIcon aria-hidden />
        Elegir fecha…
      </MenuButton>
    </div>
  )
}

function StatusCell({
  item,
  kind,
  today,
}: {
  item: MovementInstallmentItem
  kind: "income" | "expense"
  today: IsoDate
}) {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<"menu" | "calendar">("menu")
  const [pending, startTransition] = useTransition()
  const [optimistic, setOptimistic] = useOptimistic({
    paid: item.paid,
    paidDate: item.paidDate,
  })
  const status = installmentStatus({ paid: optimistic.paid, dueDate: item.dueDate }, today)
  const which = item.totalInstallments > 1 ? ` · cuota ${item.number}/${item.totalInstallments}` : ""

  function close() {
    setOpen(false)
    setView("menu")
  }

  function mark(date?: IsoDate) {
    close()
    startTransition(async () => {
      setOptimistic({ paid: true, paidDate: date ?? today })
      const r = await markInstallmentPaid({
        id: item.installmentId,
        kind,
        description: `${item.description}${which}`,
        paidDate: date,
      })
      if (!r.ok) toast.error(r.message)
    })
  }

  function unmark() {
    const previousDate = item.paidDate ?? undefined
    close()
    startTransition(async () => {
      setOptimistic({ paid: false, paidDate: null })
      const r = await setInstallmentPaid(item.installmentId, false)
      if (!r.ok) {
        toast.error(r.message)
        return
      }
      playSound("cancel")
      toast(kind === "income" ? "Marcada como no cobrada" : "Marcada como no pagada", {
        description: `${item.description}${which}`,
        action: {
          label: "Deshacer",
          onClick: () =>
            void setInstallmentPaid(item.installmentId, true, previousDate).then((res) => {
              if (res.ok) {
                playSound("success")
                toast("Cambio deshecho")
              } else {
                toast.error(res.message)
              }
            }),
        },
      })
    })
  }

  return (
    <StopRowClick>
      <Popover
        open={open}
        onOpenChange={(o) => {
          setOpen(o)
          if (!o) setView("menu")
        }}
      >
        <PopoverTrigger
          render={
            <button
              type="button"
              disabled={pending}
              aria-label={`Estado de ${item.description}`}
              className={cn(EDITABLE_TRIGGER, "-mx-1 px-1")}
            />
          }
        >
          <InstallmentStatusBadge status={status} kind={kind} />
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className={cn("p-1.5", view === "calendar" ? "w-auto p-0" : "w-56")}
        >
          {open && (
            <StatusPopoverBody
              item={item}
              kind={kind}
              today={today}
              paid={optimistic.paid}
              paidDate={optimistic.paidDate}
              view={view}
              pending={pending}
              onSetView={setView}
              onClose={close}
              onMark={mark}
              onUnmark={unmark}
            />
          )}
        </PopoverContent>
      </Popover>
    </StopRowClick>
  )
}

// --- Etiquetas inline y descripción -----------------------------------------

function TagPopoverBody({
  tags,
  availableTags,
  query,
  onQueryChange,
  onCommitTags,
}: {
  tags: TagSummary[]
  availableTags: TagSummary[]
  query: string
  onQueryChange: (next: string) => void
  onCommitTags: (nextNames: string[], optimisticNext: TagSummary[]) => void
}) {
  const selectedNames = tags.map((t) => t.name)
  const atLimit = selectedNames.length >= MAX_TAGS_PER_MOVEMENT
  const normalized = normalizeTagName(query)
  const search = query.trim().replace(/^#+/, "").trim().replace(/\s+/g, " ").toLowerCase()

  const options = availableTags.filter(
    (t) => !selectedNames.includes(t.name) && (search === "" || t.name.includes(search)),
  )
  const canCreate =
    !atLimit &&
    normalized !== null &&
    !selectedNames.includes(normalized) &&
    !availableTags.some((t) => t.name === normalized)

  function addTag(raw: string) {
    if (atLimit) return
    const clean = normalizeTagName(raw)
    if (!clean || selectedNames.includes(clean)) return
    const existing = availableTags.find((t) => t.name === clean)
    const nextItem: TagSummary = existing ?? { id: `optimistic-${clean}`, name: clean, color: null }
    onQueryChange("")
    onCommitTags([...selectedNames, clean], [...tags, nextItem])
  }

  function removeTag(name: string) {
    onCommitTags(
      selectedNames.filter((n) => n !== name),
      tags.filter((t) => t.name !== name),
    )
  }

  return (
    <div className="space-y-2">
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {tags.map((t) => (
            <TagBadge
              key={t.id}
              name={t.name}
              color={t.color}
              className="h-6 pr-1 pl-2 text-xs"
            >
              <button
                type="button"
                aria-label={`Quitar etiqueta ${t.name}`}
                onClick={() => removeTag(t.name)}
                className="inline-flex size-3.5 cursor-pointer items-center justify-center rounded-full opacity-75 hover:opacity-100"
              >
                <X className="size-2.5" />
              </button>
            </TagBadge>
          ))}
        </div>
      )}
      <Input
        autoFocus
        value={query}
        disabled={atLimit}
        onChange={(e) => onQueryChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return
            e.preventDefault()
            if (options[0]) addTag(options[0].name)
            else if (canCreate && normalized) addTag(normalized)
          }
        }}
        placeholder={
          atLimit
            ? `Máximo ${MAX_TAGS_PER_MOVEMENT} etiquetas`
            : "Busca o añade etiquetas..."
        }
        aria-label="Buscar o añadir etiqueta"
        className="h-8"
      />
      {(options.length > 0 || canCreate) && (
        <div>
          <p className="px-1.5 pb-1 text-xs text-muted-foreground">
            Selecciona una opción
          </p>
          <div
            role="listbox"
            aria-label="Etiquetas disponibles"
            className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto p-0.5"
          >
            {options.map((t) => (
              <button
                key={t.id}
                type="button"
                role="option"
                aria-selected={false}
                onClick={() => addTag(t.name)}
                className="inline-flex cursor-pointer rounded-full outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <TagBadge name={t.name} color={t.color} className="h-6" />
              </button>
            ))}
            {canCreate && normalized && (
              <button
                type="button"
                role="option"
                aria-selected={false}
                onClick={() => addTag(normalized)}
                className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-full border border-dashed border-foreground/20 px-2.5 text-xs text-muted-foreground hover:border-foreground/40 hover:text-paper focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Plus className="size-3" aria-hidden />
                <span>Crear «{normalized}»</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function DescriptionCell({
  item,
  kind,
  cardName,
  availableTags = [],
  activeTagIds,
  onTagClick,
}: {
  item: MovementInstallmentItem
  kind: "income" | "expense"
  cardName?: string
  availableTags?: TagSummary[]
  activeTagIds?: string[]
  onTagClick?: (tagId: string) => void
}) {
  const currency = assertCurrency(item.currency)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [pending, startTransition] = useTransition()
  const [tags, setOptimisticTags] = useOptimistic(item.tags)

  function commitTags(nextNames: string[], optimisticNext: TagSummary[]) {
    const previousNames = item.tags.map((t) => t.name)
    startTransition(async () => {
      setOptimisticTags(optimisticNext)
      await savePatch(
        item,
        { tags: nextNames },
        { tags: previousNames },
        "Etiquetas actualizadas",
      )
    })
  }

  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <div className="group/desc flex min-w-0 items-center gap-2">
        <span className="min-w-0 truncate leading-snug font-medium text-paper">
          {item.description}
        </span>
        {item.totalInstallments > 1 && (
          <span
            title={`Cuota ${item.number} de ${item.totalInstallments} · Total de la operación: ${formatMoney(item.movementAmountCents, currency)}`}
            className="inline-flex h-5 shrink-0 items-center rounded-md bg-foreground/[0.06] px-1.5 text-[11px] font-medium text-muted-foreground tabular-nums"
          >
            {item.number}/{item.totalInstallments}
          </span>
        )}
        {tags.length > 0 && (
          <TagBadges
            tags={tags}
            activeTagIds={activeTagIds}
            onTagClick={onTagClick}
            className="shrink-0 flex-nowrap"
          />
        )}
        <StopRowClick>
          <Popover
            open={open}
            onOpenChange={(o) => {
              setOpen(o)
              if (!o) setQuery("")
            }}
          >
            <PopoverTrigger
              render={
                <button
                  type="button"
                  disabled={pending}
                  aria-label={`Editar etiquetas de ${item.description}`}
                  className={cn(
                    "inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-opacity hover:bg-foreground/[0.06] hover:text-foreground focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ring",
                    open ? "opacity-100" : "opacity-0 group-hover/desc:opacity-100",
                  )}
                />
              }
            >
              <Tag className="size-3" aria-hidden />
            </PopoverTrigger>
            <PopoverContent align="start" className="w-64 p-2">
              {open && (
                <TagPopoverBody
                  tags={tags}
                  availableTags={availableTags}
                  query={query}
                  onQueryChange={setQuery}
                  onCommitTags={commitTags}
                />
              )}
            </PopoverContent>
          </Popover>
        </StopRowClick>
      </div>
      {kind === "expense" && (
        <div className="flex min-w-0 items-center text-[11px] leading-tight text-muted-foreground">
          {cardName ? <CardLabel name={cardName} /> : <span>Efectivo / débito</span>}
        </div>
      )}
    </div>
  )
}

// --- Celda -------------------------------------------------------------------

export type MovementCellContext = {
  item: MovementInstallmentItem
  kind: "income" | "expense"
  showSign?: boolean
  today: IsoDate
  categories: Category[]
  categoryLabel: Map<string, CategoryLabel>
  cardName?: string
  availableTags?: TagSummary[]
  activeTagIds?: string[]
  onTagClick?: (tagId: string) => void
}

export function MovementCell({ column, ...ctx }: { column: ColumnId } & MovementCellContext) {
  const item = ctx.item

  switch (column) {
    case "date":
      return <DateCell item={item} />

    case "effectiveDate":
      return <EffectiveDateCell item={item} today={ctx.today} />

    case "description":
      return (
        <DescriptionCell
          item={item}
          kind={ctx.kind}
          cardName={ctx.cardName}
          availableTags={ctx.availableTags}
          activeTagIds={ctx.activeTagIds}
          onTagClick={ctx.onTagClick}
        />
      )

    case "category":
      return (
        <CategoryCell item={item} categories={ctx.categories} categoryLabel={ctx.categoryLabel} />
      )

    case "amount":
      return <AmountCell item={item} kind={ctx.kind} showSign={ctx.showSign} />

    case "status":
      return <StatusCell item={item} kind={ctx.kind} today={ctx.today} />
  }
}
