"use client"

import { useEffect, useState, type ReactNode } from "react"
import Link from "next/link"
import { AlertCircle, Check, CheckCircle2, Clock } from "lucide-react"

import { InstallmentPaidButton } from "@/components/installment-paid-button"
import { formatPeriod } from "@/lib/cards"
import { TableCell, TableRow } from "@/components/ui/table"
import { formatIsoForDisplay, isOverdue, type IsoDate } from "@/lib/dates"
import { formatMoney } from "@/lib/money"
import { cn } from "@/lib/utils"

type Row = {
  id: string
  number: number
  dueDate: string
  amountCents: number
  paid: boolean
  paidDate?: string | null
  statementPeriod?: string | null
}

type Props = {
  rows: Row[]
  currency: "ARS" | "USD"
  today: IsoDate
  description: string
  kind: "income" | "expense"
  cardId?: string | null
  selectedInstallmentId?: string
}

function PaymentControl({
  row,
  today,
  description,
  kind,
  cardId,
  align,
}: {
  row: Row
  today: IsoDate
  description: string
  kind: "income" | "expense"
  cardId?: string | null
  align?: "start" | "end"
}) {
  if (cardId && row.statementPeriod) {
    return (
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        {row.paid && (
          <span className="inline-flex items-center gap-1 text-primary">
            <Check className="size-3.5" aria-hidden />
            Pagada{row.paidDate ? ` · ${formatIsoForDisplay(row.paidDate)}` : ""}
          </span>
        )}
        <Link
          href={`/tarjetas/${cardId}?periodo=${row.statementPeriod}`}
          className="underline underline-offset-2 hover:text-foreground"
        >
          Resumen {formatPeriod(row.statementPeriod)}
        </Link>
      </span>
    )
  }
  return (
    <InstallmentPaidButton
      id={row.id}
      paid={row.paid}
      paidDate={row.paidDate}
      today={today}
      number={row.number}
      description={description}
      kind={kind}
      align={align}
    />
  )
}

const DEFAULT_TABLE_COLUMNS = [
  "date",
  "effectiveDate",
  "description",
  "category",
  "amount",
  "status",
] as const

/** Icono de estado de la cuota (pagada / vencida / pendiente). */
function CuotaStatusIcon({ paid, overdue }: { paid: boolean; overdue: boolean }) {
  if (paid) {
    return <CheckCircle2 className="size-3.5 shrink-0 text-pulse-green" aria-hidden />
  }
  if (overdue) {
    return <AlertCircle className="size-3.5 shrink-0 text-coral-red" aria-hidden />
  }
  return <Clock className="size-3.5 shrink-0 text-ember-orange" aria-hidden />
}

/** "Cuota 3", con icono de estado, marca de vencida y fecha opcional si la columna está oculta. */
function CuotaLabel({
  row,
  today,
  showDate = false,
}: {
  row: Row
  today: IsoDate
  showDate?: boolean
}) {
  const overdue = !row.paid && isOverdue(row.dueDate, today)
  return (
    <span className="inline-flex items-center gap-2">
      <CuotaStatusIcon paid={row.paid} overdue={overdue} />
      <span className={cn("text-sm", row.paid ? "text-muted-foreground" : "font-medium text-foreground")}>
        Cuota {row.number}
      </span>
      {overdue && (
        <>
          {" "}
          <span className="rounded-full bg-coral-red/15 px-2 py-0.5 text-[11px] font-medium text-coral-red">
            vencida
          </span>
        </>
      )}
      {showDate && (
        <span
          className={cn(
            "text-xs tabular-nums",
            row.paid
              ? "text-muted-foreground"
              : overdue
                ? "font-medium text-coral-red"
                : "text-muted-foreground",
          )}
        >
          ·{" "}
          {row.paid
            ? formatIsoForDisplay(row.paidDate ?? row.dueDate)
            : overdue
              ? `Venció ${formatIsoForDisplay(row.dueDate)}`
              : formatIsoForDisplay(row.dueDate)}
        </span>
      )}
    </span>
  )
}

/**
 * Las cuotas de un movimiento, como filas de la MISMA tabla que las contiene:
 * la fecha efectiva/vencimiento cae en la columna Pago / Vto. (`effectiveDate`),
 * "Cuota N" en Descripción, el importe en Importe y el botón en Estado;
 * la columna Operación (`date`) queda vacía porque pertenece al movimiento padre.
 * Si el usuario oculta `effectiveDate`, la fecha se muestra junto a "Cuota N"
 * para que nunca quede invisible.
 *
 * `colSpan` no se usa en ninguna celda: cada una cae en su columna sola,
 * siguiendo el orden de `columns` (el que eligió la persona en la tabla). La
 * primera va vacía porque es la del chevron, que es del movimiento y no de la
 * cuota.
 */
const COLLAPSE_MS = 200

function AnimatedCell({
  visible,
  allowOverflow = false,
  className,
  children,
}: {
  visible: boolean
  allowOverflow?: boolean
  className?: string
  children?: ReactNode
}) {
  return (
    <div
      className={cn(
        "grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none",
        visible ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
      )}
    >
      <div className={allowOverflow && visible ? "overflow-visible" : "overflow-hidden"}>
        <div
          className={cn(
            "transition-[padding] duration-200 ease-out motion-reduce:transition-none",
            visible ? "py-2" : "py-0",
            className,
          )}
        >
          {children}
        </div>
      </div>
    </div>
  )
}

export function InstallmentTableRows({
  rows,
  currency,
  today,
  description,
  kind,
  cardId,
  columns = DEFAULT_TABLE_COLUMNS,
  open = true,
}: Props & { columns?: readonly string[]; open?: boolean }) {
  const [rendered, setRendered] = useState(open)
  const [visible, setVisible] = useState(false)

  if (open && !rendered) {
    setRendered(true)
  }
  if (!open && visible) {
    setVisible(false)
  }

  useEffect(() => {
    if (open) {
      let frame2 = 0
      const frame1 = requestAnimationFrame(() => {
        frame2 = requestAnimationFrame(() => setVisible(true))
      })
      return () => {
        cancelAnimationFrame(frame1)
        cancelAnimationFrame(frame2)
      }
    }
    const timer = setTimeout(() => setRendered(false), COLLAPSE_MS)
    return () => clearTimeout(timer)
  }, [open])

  if (!rendered) return null

  const hasEffectiveDateCol = columns.includes("effectiveDate")

  function cell(col: string, row: Row) {
    const overdue = !row.paid && isOverdue(row.dueDate, today)
    switch (col) {
      case "date":
        return (
          <TableCell key={col} className="px-3 py-0">
            <AnimatedCell visible={visible} />
          </TableCell>
        )
      case "effectiveDate":
        return (
          <TableCell
            key={col}
            className={cn(
              "px-3 py-0 text-xs tabular-nums",
              row.paid
                ? "text-foreground"
                : overdue
                  ? "font-medium text-coral-red"
                  : "text-muted-foreground",
            )}
          >
            <AnimatedCell visible={visible}>
              {row.paid
                ? formatIsoForDisplay(row.paidDate ?? row.dueDate)
                : overdue
                  ? `Venció ${formatIsoForDisplay(row.dueDate)}`
                  : formatIsoForDisplay(row.dueDate)}
            </AnimatedCell>
          </TableCell>
        )
      case "description":
        return (
          <TableCell key={col} className="py-0 pr-3 pl-6">
            <AnimatedCell visible={visible}>
              <CuotaLabel row={row} today={today} showDate={!hasEffectiveDateCol} />
            </AnimatedCell>
          </TableCell>
        )
      case "amount":
        return (
          <TableCell
            key={col}
            className={cn(
              "px-3 py-0 text-right text-sm tabular-nums",
              row.paid ? "text-muted-foreground" : "font-medium text-paper",
            )}
          >
            <AnimatedCell visible={visible}>{formatMoney(row.amountCents, currency)}</AnimatedCell>
          </TableCell>
        )
      case "status":
        return (
          <TableCell key={col} className="overflow-visible px-3 py-0">
            <AnimatedCell visible={visible} allowOverflow>
              <PaymentControl
                row={row}
                today={today}
                description={description}
                kind={kind}
                cardId={cardId}
                align="start"
              />
            </AnimatedCell>
          </TableCell>
        )
      default:
        return (
          <TableCell key={col} className="px-3 py-0">
            <AnimatedCell visible={visible} />
          </TableCell>
        )
    }
  }

  return (
    <>
      {rows.map((row) => (
        <TableRow
          key={row.id}
          aria-hidden={!open || undefined}
          className={cn(
            "border-b bg-foreground/[0.02] transition-colors duration-200 hover:bg-foreground/[0.035]",
            visible ? "border-border/40" : "border-transparent",
          )}
        >
          <TableCell
            className={cn(
              "border-l-2 px-2 py-0 transition-colors duration-200",
              visible ? "border-primary/50" : "border-transparent",
            )}
          >
            <AnimatedCell visible={visible} />
          </TableCell>
          {columns.map((col) => cell(col, row))}
          <TableCell className="px-3 py-0">
            <AnimatedCell visible={visible} />
          </TableCell>
        </TableRow>
      ))}
    </>
  )
}

/**
 * Las mismas cuotas fuera de una tabla (tarjetas móviles y dashboard):
 * cada cuota se presenta en una fila limpia dentro de un contenedor sutil.
 */
export function InstallmentRows({
  rows,
  currency,
  today,
  description,
  kind,
  cardId,
  selectedInstallmentId,
}: Props) {
  return (
    <ul className="divide-y divide-foreground/[0.05] overflow-hidden rounded-lg border border-foreground/[0.06] bg-foreground/[0.02]">
      {rows.map((row) => {
        const overdue = !row.paid && isOverdue(row.dueDate, today)
        const isSelected = selectedInstallmentId === row.id
        return (
          <li
            key={row.id}
            data-selected={isSelected || undefined}
            className={cn(
              "space-y-2 px-3 py-2.5 transition-colors",
              isSelected && "bg-primary/[0.06] shadow-[inset_2px_0_0_var(--color-primary)]",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <CuotaLabel row={row} today={today} />
              <span
                className={cn(
                  "shrink-0 text-sm tabular-nums",
                  row.paid ? "text-muted-foreground" : "font-medium text-foreground",
                )}
              >
                {formatMoney(row.amountCents, currency)}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pl-5">
              <span
                className={cn(
                  "text-xs tabular-nums",
                  overdue ? "text-coral-red" : "text-muted-foreground",
                )}
              >
                {row.paid && row.paidDate
                  ? `${kind === "income" ? "Cobrada" : "Pagada"} el ${formatIsoForDisplay(row.paidDate)}`
                  : `${overdue ? "Venció" : "Vence"} ${formatIsoForDisplay(row.dueDate)}`}
              </span>
              <PaymentControl
                row={row}
                today={today}
                description={description}
                kind={kind}
                cardId={cardId}
              />
            </div>
          </li>
        )
      })}
    </ul>
  )
}
