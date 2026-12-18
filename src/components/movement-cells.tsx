"use client"

import { useMemo, useOptimistic, useRef, useState, useTransition, type ReactNode } from "react"
import Link from "next/link"
import { es } from "date-fns/locale/es"
import { CalendarIcon, Check, CreditCard, Plus, Tag, Undo2, X } from "lucide-react"
import { toast } from "sonner"

import { CategoryBadge } from "@/components/category-badge"
import { InstallmentPaidButton } from "@/components/installment-paid-button"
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
import { pluralize } from "@/lib/movement-list-view"
import { summarizeMovementStatus } from "@/lib/movement-status"
import { MAX_TAGS_PER_MOVEMENT, normalizeTagName } from "@/lib/schemas"
import { cn } from "@/lib/utils"
import {
  patchMovement,
  setInstallmentPaid,
  type MovementPatch,
} from "@/server/actions/movements"
import type { Category, MovementListItem, TagSummary } from "@/server/queries"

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

function CardLabel({ name }: { name: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
      <CreditCard className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate">{name}</span>
    </span>
  )
}

/**
 * Corta el click y el teclado para que editar una celda no despliegue la
 * fila. Lo que se abre en un portal (popover, menú) es hijo de React de este
 * span, así que también queda cubierto.
 */
function StopRowToggle({ children }: { children: ReactNode }) {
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

/**
 * Guarda un cambio de un campo con `patchMovement` y ofrece "Deshacer" en el
 * toast, con el valor previo. Mismo patrón que `installment-toasts`.
 */
async function savePatch(
  movement: MovementListItem,
  patch: MovementPatch,
  undo: MovementPatch,
  label: string,
): Promise<boolean> {
  const result = await patchMovement(movement.id, patch)
  if (!result.ok) {
    toast.error(result.message)
    return false
  }
  toast.success(label, {
    description: movement.description,
    action: {
      label: "Deshacer",
      onClick: () =>
        void patchMovement(movement.id, undo).then((r) => {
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
  movement,
  categories,
  categoryLabel,
}: {
  movement: MovementListItem
  categories: Category[]
  categoryLabel: Map<string, CategoryLabel>
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [pending, startTransition] = useTransition()
  const [categoryId, setOptimistic] = useOptimistic(movement.categoryId)
  const label = categoryId ? categoryLabel.get(categoryId) : undefined

  function choose(id: string) {
    setOpen(false)
    setQuery("")
    if (id === movement.categoryId) return
    const previous = movement.categoryId
    startTransition(async () => {
      setOptimistic(id)
      await savePatch(
        movement,
        { categoryId: id },
        previous ? { categoryId: previous } : { categoryId: id },
        "Categoría cambiada",
      )
    })
  }

  return (
    <StopRowToggle>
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
              aria-label={`Cambiar categoría de ${movement.description}`}
              className={EDITABLE_TRIGGER}
            />
          }
        >
          {label ? <CategoryBadge name={label.name} hue={label.hue} /> : <span className="text-muted-foreground">—</span>}
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 p-2">
          {open && (
            <CategoryPopoverBody
              categories={categories}
              kind={movement.kind}
              categoryLabel={categoryLabel}
              currentCategoryId={categoryId}
              keepId={movement.categoryId}
              query={query}
              onQueryChange={setQuery}
              onChoose={choose}
            />
          )}
        </PopoverContent>
      </Popover>
    </StopRowToggle>
  )
}

// --- Fecha -------------------------------------------------------------------

function DateCell({ movement }: { movement: MovementListItem }) {
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()
  const [date, setOptimistic] = useOptimistic(movement.date)
  const editable = movement.installments.length === 1

  if (!editable) {
    return <span title={VARIAS_CUOTAS_HINT}>{formatIsoForDisplay(date)}</span>
  }

  function choose(d: Date | undefined) {
    if (!d) return
    setOpen(false)
    const next = dateToIso(d)
    if (next === movement.date) return
    const previous = movement.date
    startTransition(async () => {
      setOptimistic(next)
      await savePatch(movement, { date: next }, { date: previous }, "Fecha cambiada")
    })
  }

  return (
    <StopRowToggle>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <button
              type="button"
              disabled={pending}
              aria-label={`Cambiar fecha de ${movement.description}`}
              className={cn(EDITABLE_TRIGGER, "tabular-nums")}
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
    </StopRowToggle>
  )
}

// --- Importe -----------------------------------------------------------------

function centsToInput(cents: number): string {
  return formatAmountInput((cents / 100).toFixed(2).replace(".", ","))
}

function AmountCell({
  movement,
  kind,
  showSign = false,
}: {
  movement: MovementListItem
  kind: "income" | "expense"
  showSign?: boolean
}) {
  const currency = assertCurrency(movement.currency)
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState("")
  const [error, setError] = useState(false)
  const [pending, startTransition] = useTransition()
  const [amount, setOptimistic] = useOptimistic(movement.amountCents)
  const done = useRef(false)
  const editable = movement.installments.length === 1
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
    setText(centsToInput(movement.amountCents))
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
    if (cents === movement.amountCents) return
    const previous = movement.amountCents
    startTransition(async () => {
      setOptimistic(cents)
      await savePatch(movement, { amountCents: cents }, { amountCents: previous }, "Importe cambiado")
    })
  }

  function cancel() {
    done.current = true
    setEditing(false)
  }

  if (editing) {
    return (
      <StopRowToggle>
        <Input
          autoFocus
          inputMode="decimal"
          aria-label={`Importe de ${movement.description}`}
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
      </StopRowToggle>
    )
  }

  return (
    <StopRowToggle>
      <button
        type="button"
        disabled={pending}
        onClick={start}
        aria-label={`Cambiar importe de ${movement.description}`}
        className={cn(EDITABLE_TRIGGER, "tabular-nums", amountClass)}
      >
        {formatted}
      </button>
    </StopRowToggle>
  )
}

// --- Estado ------------------------------------------------------------------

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
  movement,
  kind,
  today,
  single,
  singlePaid,
  singlePaidDate,
  view,
  pending,
  onSetView,
  onClose,
  onMark,
  onUnmark,
}: {
  movement: MovementListItem
  kind: "income" | "expense"
  today: IsoDate
  single: MovementListItem["installments"][number] | null
  singlePaid: boolean
  singlePaidDate: IsoDate | null
  view: "menu" | "calendar"
  pending: boolean
  onSetView: (view: "menu" | "calendar") => void
  onClose: () => void
  onMark: (date?: IsoDate) => void
  onUnmark: () => void
}) {
  const currency = assertCurrency(movement.currency)
  const word = paidWord(kind)

  if (movement.creditCardId) {
    const periods = [
      ...new Set(
        movement.installments
          .filter((i) => i.statementPeriod)
          .map((i) => i.statementPeriod as string),
      ),
    ]
    return (
      <div className="space-y-0.5">
        <p className="px-2 pt-1 pb-1.5 text-xs text-muted-foreground">
          Las cuotas de tarjeta se pagan con el resumen.
        </p>
        {periods.map((p) => (
          <Link
            key={p}
            href={`/tarjetas/${movement.creditCardId}?periodo=${p}`}
            onClick={onClose}
            className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent/60"
          >
            <CreditCard className="size-3.5 text-muted-foreground" aria-hidden />
            Resumen {formatPeriod(p)}
          </Link>
        ))}
      </div>
    )
  }

  if (single) {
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
    if (singlePaid) {
      return (
        <div className="space-y-0.5">
          <p className="px-2 pt-1 pb-1.5 text-xs text-muted-foreground">
            {word}
            {singlePaidDate && ` · ${formatShortDate(singlePaidDate, today)}`}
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

  return (
    <ul className="max-h-72 space-y-1 overflow-y-auto">
      {movement.installments.map((i) => (
        <li key={i.id} className="flex items-center justify-between gap-3 rounded-md px-2 py-1 text-sm">
          <span className="min-w-0">
            <span className="block">Cuota {i.number}</span>
            <span className="block text-xs text-muted-foreground tabular-nums">
              {formatIsoForDisplay(i.dueDate)} · {formatMoney(i.amountCents, currency)}
            </span>
          </span>
          <InstallmentPaidButton
            id={i.id}
            paid={i.paid}
            paidDate={i.paidDate}
            today={today}
            number={i.number}
            description={movement.description}
            kind={kind}
          />
        </li>
      ))}
    </ul>
  )
}

function StatusCell({
  movement,
  kind,
  today,
}: {
  movement: MovementListItem
  kind: "income" | "expense"
  today: IsoDate
}) {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<"menu" | "calendar">("menu")
  const [pending, startTransition] = useTransition()
  const single = movement.installments.length === 1 ? movement.installments[0] : null
  const [optimisticSingle, setOptimisticSingle] = useOptimistic(
    single ? { paid: single.paid, paidDate: single.paidDate } : null,
  )
  const effectiveInstallments =
    single && optimisticSingle
      ? [{ ...single, paid: optimisticSingle.paid, paidDate: optimisticSingle.paidDate }]
      : movement.installments
  const summary = summarizeMovementStatus(effectiveInstallments, today)

  function close() {
    setOpen(false)
    setView("menu")
  }

  function mark(date?: IsoDate) {
    if (!single) return
    close()
    startTransition(async () => {
      setOptimisticSingle({ paid: true, paidDate: date ?? today })
      const r = await markInstallmentPaid({
        id: single.id,
        kind,
        description: movement.description,
        paidDate: date,
      })
      if (!r.ok) toast.error(r.message)
    })
  }

  function unmark() {
    if (!single) return
    const previousDate = single.paidDate ?? undefined
    close()
    startTransition(async () => {
      setOptimisticSingle({ paid: false, paidDate: null })
      const r = await setInstallmentPaid(single.id, false)
      if (!r.ok) {
        toast.error(r.message)
        return
      }
      playSound("cancel")
      toast(kind === "income" ? "Marcada como no cobrada" : "Marcada como no pagada", {
        description: movement.description,
        action: {
          label: "Deshacer",
          onClick: () =>
            void setInstallmentPaid(single.id, true, previousDate).then((res) => {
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
    <StopRowToggle>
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
              aria-label={`Estado de ${movement.description}`}
              className={cn(EDITABLE_TRIGGER, "-mx-1 px-1")}
            />
          }
        >
          <MovementStatusBadge {...summary} />
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className={cn("p-1.5", view === "calendar" ? "w-auto p-0" : single || movement.creditCardId ? "w-56" : "w-80")}
        >
          {open && (
            <StatusPopoverBody
              movement={movement}
              kind={kind}
              today={today}
              single={single}
              singlePaid={optimisticSingle?.paid ?? false}
              singlePaidDate={optimisticSingle?.paidDate ?? null}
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
    </StopRowToggle>
  )
}

// --- Etiquetas inline --------------------------------------------------------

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
  movement,
  availableTags = [],
  activeTagIds,
  onTagClick,
}: {
  movement: MovementListItem
  availableTags?: TagSummary[]
  activeTagIds?: string[]
  onTagClick?: (tagId: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [pending, startTransition] = useTransition()
  const [tags, setOptimisticTags] = useOptimistic(movement.tags)

  function commitTags(nextNames: string[], optimisticNext: TagSummary[]) {
    const previousNames = movement.tags.map((t) => t.name)
    startTransition(async () => {
      setOptimisticTags(optimisticNext)
      await savePatch(
        movement,
        { tags: nextNames },
        { tags: previousNames },
        "Etiquetas actualizadas",
      )
    })
  }

  return (
    <div className="group/desc flex min-w-0 items-center gap-2">
      <span className="min-w-0 truncate font-medium text-paper">{movement.description}</span>
      {tags.length > 0 && (
        <TagBadges
          tags={tags}
          activeTagIds={activeTagIds}
          onTagClick={onTagClick}
          className="shrink-0 flex-nowrap"
        />
      )}
      <StopRowToggle>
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
                aria-label={`Editar etiquetas de ${movement.description}`}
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
      </StopRowToggle>
    </div>
  )
}

// --- Celda -------------------------------------------------------------------

export type MovementCellContext = {
  movement: MovementListItem
  kind: "income" | "expense"
  showSign?: boolean
  today: IsoDate
  categories: Category[]
  categoryLabel: Map<string, CategoryLabel>
  cardName?: string
  nextText: string | null
  availableTags?: TagSummary[]
  activeTagIds?: string[]
  onTagClick?: (tagId: string) => void
}

export function MovementCell({ column, ...ctx }: { column: ColumnId } & MovementCellContext) {
  const m = ctx.movement
  const total = m.installments.length

  switch (column) {
    case "date":
      return <DateCell movement={m} />

    case "description":
      return (
        <DescriptionCell
          movement={m}
          availableTags={ctx.availableTags}
          activeTagIds={ctx.activeTagIds}
          onTagClick={ctx.onTagClick}
        />
      )

    case "category":
      return (
        <CategoryCell movement={m} categories={ctx.categories} categoryLabel={ctx.categoryLabel} />
      )

    case "paymentMethod":
      if (ctx.kind === "income") {
        return <span className="text-muted-foreground">—</span>
      }
      return ctx.cardName ? (
        <CardLabel name={ctx.cardName} />
      ) : (
        <span className="text-xs text-muted-foreground">Efectivo / débito</span>
      )

    case "installments": {
      if (total <= 1) return <span className="text-muted-foreground/60">—</span>
      const paid = m.installments.filter((i) => i.paid).length
      const pct = Math.round((paid / total) * 100)
      return (
        <span
          className="inline-flex items-center gap-2 text-xs font-medium tabular-nums text-muted-foreground"
          title={`${paid} de ${total} cuotas pagas`}
        >
          <span>
            {paid}/{total}
          </span>
          <span
            aria-hidden
            className="h-1 w-7 overflow-hidden rounded-full bg-foreground/10"
          >
            <span
              className={cn(
                "block h-full rounded-full transition-all",
                paid === total ? "bg-pulse-green" : "bg-foreground/50",
              )}
              style={{ width: `${pct}%` }}
            />
          </span>
        </span>
      )
    }

    case "nextDue":
      return ctx.nextText ? (
        <span className="text-xs">{ctx.nextText}</span>
      ) : (
        <span className="text-muted-foreground">—</span>
      )

    case "amount":
      return <AmountCell movement={m} kind={ctx.kind} showSign={ctx.showSign} />

    case "status":
      return <StatusCell movement={m} kind={ctx.kind} today={ctx.today} />
  }
}
