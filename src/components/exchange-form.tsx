"use client"

import { useActionState, useState } from "react"
import Link from "next/link"
import { ArrowDownLeft, ArrowUpRight, RotateCcw } from "lucide-react"
import { toast } from "sonner"

import { DateField } from "@/components/date-field"
import { Segmented } from "@/components/segmented"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Spinner } from "@/components/ui/spinner"
import { useActionSuccess } from "@/hooks/use-action-success"
import { playSound } from "@/lib/click-sound"
import { formatIsoForDisplay, type IsoDate } from "@/lib/dates"
import {
  convertToArs,
  formatAmountInput,
  formatMoney,
  parseAmountToCents,
  parseDecimalInput,
} from "@/lib/money"
import type { RatePreference } from "@/lib/rate"
import { createExchange } from "@/server/actions/movements"

const RATE_LABELS: Record<RatePreference, string> = {
  oficial: "Oficial",
  blue: "Blue",
  mep: "MEP",
}

const RATE_FORMAT = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

function formatRateForInput(rate: number | null): string {
  if (rate === null) return ""
  return String(rate).replace(".", ",")
}

type Props = {
  buyRate: number | null
  sellRate: number | null
  preferredRate: RatePreference
  today: IsoDate
}

export function ExchangeForm({ buyRate, sellRate, preferredRate, today }: Props) {
  const [state, action, pending] = useActionState(createExchange, null)
  const [direction, setDirection] = useState<"buy" | "sell">("buy")
  const [date, setDate] = useState<IsoDate>(today)
  const [usdInput, setUsdInput] = useState("")
  const [rateInput, setRateInput] = useState(() => formatRateForInput(buyRate))

  const suggested = direction === "buy" ? buyRate : sellRate
  const parsedUsdCents = parseAmountToCents(usdInput)
  const parsedRate = parseDecimalInput(rateInput)
  const hasValidPreview =
    parsedUsdCents !== null && parsedUsdCents > 0 && parsedRate !== null && parsedRate > 0
  const previewArsCents = hasValidPreview ? convertToArs(parsedUsdCents, parsedRate) : null
  const rateDiffersFromSuggested =
    suggested !== null && (parsedRate === null || Math.abs(parsedRate - suggested) > 0.0001)

  function handleDirectionChange(next: "buy" | "sell") {
    setDirection(next)
    const nextSuggested = next === "buy" ? buyRate : sellRate
    setRateInput(formatRateForInput(nextSuggested))
  }

  useActionSuccess(state, () => {
    playSound("success")
    setUsdInput("")
    toast.success(direction === "buy" ? "Compra registrada" : "Venta registrada")
  })

  return (
    <Card size="sm" className="lg:sticky lg:top-16">
      <CardHeader>
        <CardTitle className="text-base">Nueva operación</CardTitle>
        <CardDescription className="text-xs">
          Afecta tus saldos en pesos y dólares al instante.
        </CardDescription>
        <CardAction>
          <Link
            href="/ajustes/saldo"
            title="Cambiar cotización de referencia en Ajustes"
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md"
          >
            <Badge variant="secondary" className="hover:bg-accent">
              {RATE_LABELS[preferredRate]}
            </Badge>
          </Link>
        </CardAction>
      </CardHeader>

      <CardContent>
        <form action={action} className="space-y-4">
          <input type="hidden" name="direction" value={direction} />

          <Segmented
            label="Sentido de la operación"
            value={direction}
            onChange={handleDirectionChange}
            options={[
              {
                value: "buy",
                label: (
                  <span className="inline-flex items-center justify-center gap-1.5">
                    <ArrowDownLeft className="size-3.5 text-pulse-green" aria-hidden />
                    Compra
                  </span>
                ),
              },
              {
                value: "sell",
                label: (
                  <span className="inline-flex items-center justify-center gap-1.5">
                    <ArrowUpRight className="size-3.5 text-ember-orange" aria-hidden />
                    Venta
                  </span>
                ),
              },
            ]}
          />

          <FieldGroup className="gap-3.5">
            <Field>
              <FieldLabel htmlFor="date">Fecha</FieldLabel>
              <DateField
                id="date"
                hiddenName="date"
                value={date}
                onChange={setDate}
                ariaLabel={`Fecha: ${formatIsoForDisplay(date)}`}
                className="h-9 w-full justify-start font-normal"
              />
            </Field>

            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-1">
              <Field>
                <FieldLabel htmlFor="usdCents">Dólares</FieldLabel>
                <InputGroup>
                  <InputGroupAddon align="inline-start">US$</InputGroupAddon>
                  <InputGroupInput
                    id="usdCents"
                    name="usdCents"
                    inputMode="decimal"
                    placeholder="0,00"
                    value={usdInput}
                    onChange={(e) => setUsdInput((prev) => formatAmountInput(e.target.value, prev))}
                    className="tabular-nums"
                    required
                  />
                </InputGroup>
              </Field>

              <Field>
                <div className="flex items-center justify-between gap-2">
                  <FieldLabel htmlFor="rate">Tipo de cambio</FieldLabel>
                  {suggested !== null && rateDiffersFromSuggested && (
                    <button
                      type="button"
                      onClick={() => setRateInput(formatRateForInput(suggested))}
                      className="text-muted-foreground hover:text-foreground inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium tabular-nums transition-colors"
                    >
                      <RotateCcw className="size-3" aria-hidden />
                      Usar ${RATE_FORMAT.format(suggested)}
                    </button>
                  )}
                </div>
                <InputGroup>
                  <InputGroupAddon align="inline-start">$</InputGroupAddon>
                  <InputGroupInput
                    id="rate"
                    name="rate"
                    inputMode="decimal"
                    placeholder="0,00"
                    value={rateInput}
                    onChange={(e) => setRateInput(e.target.value)}
                    className="tabular-nums"
                    required
                  />
                </InputGroup>
                {suggested === null && (
                  <FieldDescription className="text-xs">
                    No pudimos traer la cotización. Escribila a mano.
                  </FieldDescription>
                )}
              </Field>
            </div>
          </FieldGroup>

          <div
            aria-live="polite"
            className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-muted/40 px-3 py-2.5"
          >
            <div className="min-w-0">
              <p className="text-muted-foreground text-xs font-medium">
                {direction === "buy" ? "Pagás en pesos" : "Recibís en pesos"}
              </p>
              <p className="text-muted-foreground mt-0.5 truncate text-[11px] tabular-nums">
                {hasValidPreview && parsedUsdCents !== null && parsedRate !== null
                  ? `${formatMoney(parsedUsdCents, "USD")} × $${RATE_FORMAT.format(parsedRate)}`
                  : "Ingresá el monto y la cotización"}
              </p>
            </div>
            <p className="shrink-0 text-base font-semibold tracking-tight text-paper tabular-nums">
              {previewArsCents !== null ? formatMoney(previewArsCents, "ARS") : "—"}
            </p>
          </div>

          {state && !state.ok && (
            <p className="text-destructive text-sm" role="alert">
              {state.message}
            </p>
          )}

          <Button type="submit" disabled={pending} className="w-full">
            {pending && <Spinner />}
            {pending
              ? "Guardando…"
              : direction === "buy"
                ? "Registrar compra"
                : "Registrar venta"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
