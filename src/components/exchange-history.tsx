"use client"

import { useState } from "react"
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Info, Trash2 } from "lucide-react"

import { DeleteMovementDialog } from "@/components/delete-movement-button"
import { Segmented } from "@/components/segmented"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatIsoForDisplay, type IsoDate } from "@/lib/dates"
import { convertToArs, formatMoney } from "@/lib/money"
import { pluralize } from "@/lib/utils"
import type { ExchangeRow } from "@/server/queries"

const RATE_FORMAT = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

type Filter = "all" | "buy" | "sell"

function exchangeArsCents(exchange: ExchangeRow): number {
  return convertToArs(exchange.amountCents, Number(exchange.rate))
}

function DirectionBadge({ direction }: { direction: string | null }) {
  const isBuy = direction === "buy"
  return (
    <Badge variant={isBuy ? "success" : "warning"} className="gap-1">
      {isBuy ? (
        <ArrowDownLeft className="size-3" aria-hidden />
      ) : (
        <ArrowUpRight className="size-3" aria-hidden />
      )}
      {isBuy ? "Compra" : "Venta"}
    </Badge>
  )
}

function DeleteExchangeIconButton({ exchange }: { exchange: ExchangeRow }) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={pending}
        aria-label={`Borrar ${exchange.description.toLowerCase()} del ${formatIsoForDisplay(exchange.date)}`}
        title="Borrar operación"
        className="text-muted-foreground hover:text-coral-red"
        onClick={() => setOpen(true)}
      >
        <Trash2 className="size-4" aria-hidden />
      </Button>
      <DeleteMovementDialog
        id={exchange.id}
        description={exchange.description}
        open={open}
        onOpenChange={setOpen}
        onPendingChange={setPending}
      />
    </>
  )
}

function MobileExchangeRow({ exchange }: { exchange: ExchangeRow }) {
  const arsCents = exchangeArsCents(exchange)
  return (
    <li className="flex items-center justify-between gap-3 py-3">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex items-center gap-2">
          <DirectionBadge direction={exchange.direction} />
          <span className="text-muted-foreground text-xs tabular-nums">
            {formatIsoForDisplay(exchange.date)}
          </span>
        </div>
        <span className="text-muted-foreground truncate text-xs tabular-nums">
          TC ${RATE_FORMAT.format(Number(exchange.rate))}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <div className="text-right">
          <p className="text-sm font-medium text-paper tabular-nums">
            {formatMoney(exchange.amountCents, "USD")}
          </p>
          <p className="text-muted-foreground text-xs tabular-nums">
            {formatMoney(arsCents, "ARS", 0)}
          </p>
        </div>
        <DeleteExchangeIconButton exchange={exchange} />
      </div>
    </li>
  )
}

function ExchangeDesktopTable({
  rows,
  showFooter,
  dimmed = false,
}: {
  rows: ExchangeRow[]
  showFooter?: boolean
  dimmed?: boolean
}) {
  const totalUsd = rows.reduce((acc, e) => acc + e.amountCents, 0)
  const totalArs = rows.reduce((acc, e) => acc + exchangeArsCents(e), 0)

  return (
    <div
      className={
        dimmed
          ? "overflow-hidden rounded-lg border border-border/60 opacity-70"
          : "overflow-hidden rounded-lg border border-border/80"
      }
    >
      <Table>
        <TableHeader className="bg-muted/40 [&_tr]:border-b [&_tr]:border-border/80">
          <TableRow className="border-b border-border/80 hover:bg-transparent">
            <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground/85">
              Operación
            </TableHead>
            <TableHead className="h-9 px-3 text-xs font-medium text-muted-foreground/85">
              Fecha
            </TableHead>
            <TableHead className="h-9 px-3 text-right text-xs font-medium text-muted-foreground/85">
              Dólares
            </TableHead>
            <TableHead className="h-9 px-3 text-right text-xs font-medium text-muted-foreground/85">
              Tipo de cambio
            </TableHead>
            <TableHead className="h-9 px-3 text-right text-xs font-medium text-muted-foreground/85">
              Pesos
            </TableHead>
            <TableHead className="h-9 w-11 px-2">
              <span className="sr-only">Acciones</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((exchange) => {
            const arsCents = exchangeArsCents(exchange)
            return (
              <TableRow key={exchange.id} className="border-border/50">
                <TableCell className="px-3 py-2.5">
                  <DirectionBadge direction={exchange.direction} />
                </TableCell>
                <TableCell className="text-muted-foreground px-3 py-2.5 text-sm tabular-nums">
                  {formatIsoForDisplay(exchange.date)}
                </TableCell>
                <TableCell className="px-3 py-2.5 text-right font-medium text-paper tabular-nums">
                  {formatMoney(exchange.amountCents, "USD")}
                </TableCell>
                <TableCell className="text-muted-foreground px-3 py-2.5 text-right text-sm tabular-nums">
                  ${RATE_FORMAT.format(Number(exchange.rate))}
                </TableCell>
                <TableCell className="px-3 py-2.5 text-right text-sm tabular-nums">
                  {formatMoney(arsCents, "ARS", 0)}
                </TableCell>
                <TableCell className="px-2 py-2 text-right">
                  <DeleteExchangeIconButton exchange={exchange} />
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
        {showFooter && (
          <TableFooter className="bg-muted/30">
            <TableRow className="border-t border-border/80 hover:bg-transparent">
              <TableCell colSpan={2} className="text-muted-foreground px-3 py-2 text-xs font-medium">
                Total ({pluralize(rows.length, "operación", "operaciones")})
              </TableCell>
              <TableCell className="px-3 py-2 text-right text-xs font-semibold text-paper tabular-nums">
                {formatMoney(totalUsd, "USD")}
              </TableCell>
              <TableCell className="px-3 py-2" />
              <TableCell className="px-3 py-2 text-right text-xs font-semibold text-paper tabular-nums">
                {formatMoney(totalArs, "ARS", 0)}
              </TableCell>
              <TableCell className="px-2 py-2" />
            </TableRow>
          </TableFooter>
        )}
      </Table>
    </div>
  )
}

export function ExchangeHistory({
  exchanges,
  anteriores,
  initialBalanceDate,
}: {
  exchanges: ExchangeRow[]
  anteriores: ExchangeRow[]
  initialBalanceDate: IsoDate
}) {
  const [filter, setFilter] = useState<Filter>("all")

  const filtered =
    filter === "all" ? exchanges : exchanges.filter((e) => e.direction === filter)
  const hasBothDirections =
    exchanges.some((e) => e.direction === "buy") &&
    exchanges.some((e) => e.direction === "sell")

  return (
    <Card size="sm" className="min-w-0">
      <CardHeader className="items-center gap-3 sm:flex-row">
        <div className="flex items-center gap-2">
          <CardTitle className="text-base">Operaciones</CardTitle>
          {exchanges.length > 0 && (
            <Badge variant="secondary" className="tabular-nums">
              {filtered.length}
            </Badge>
          )}
        </div>

        {hasBothDirections && (
          <CardAction className="w-full sm:w-auto">
            <Segmented
              label="Filtrar operaciones"
              size="sm"
              value={filter}
              onChange={setFilter}
              className="sm:w-56"
              options={[
                { value: "all", label: "Todas" },
                { value: "buy", label: "Compras" },
                { value: "sell", label: "Ventas" },
              ]}
            />
          </CardAction>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {exchanges.length === 0 ? (
          <Empty className="border-0 py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ArrowLeftRight aria-hidden />
              </EmptyMedia>
              <EmptyTitle>Sin operaciones todavía</EmptyTitle>
              <EmptyDescription>
                Todavía no registraste ninguna compra ni venta de dólares.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : filtered.length === 0 ? (
          <Empty className="border-0 py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ArrowLeftRight aria-hidden />
              </EmptyMedia>
              <EmptyTitle>
                {filter === "buy" ? "Sin compras registradas" : "Sin ventas registradas"}
              </EmptyTitle>
              <EmptyDescription>
                Cambiá el filtro para ver el resto de tus operaciones.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <div className="hidden sm:block">
              <ExchangeDesktopTable
                rows={filtered}
                showFooter={filtered.length > 1}
              />
            </div>

            <ul className="divide-y divide-border/60 sm:hidden">
              {filtered.map((exchange) => (
                <MobileExchangeRow key={exchange.id} exchange={exchange} />
              ))}
            </ul>
          </>
        )}

        {anteriores.length > 0 && (
          <div className="space-y-3 border-t border-border/70 pt-4">
            <Alert>
              <Info aria-hidden />
              <AlertDescription>
                {anteriores.length === 1
                  ? "Hay 1 operación anterior"
                  : `Hay ${anteriores.length} operaciones anteriores`}{" "}
                al {formatIsoForDisplay(initialBalanceDate)}, la fecha de tu saldo inicial. No
                afectan tu saldo actual. Si la fecha quedó mal tipeada, borralas y cargalas de
                nuevo.
              </AlertDescription>
            </Alert>

            <div className="hidden sm:block">
              <ExchangeDesktopTable rows={anteriores} dimmed />
            </div>

            <ul className="divide-y divide-border/60 opacity-70 sm:hidden">
              {anteriores.map((exchange) => (
                <MobileExchangeRow key={exchange.id} exchange={exchange} />
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
