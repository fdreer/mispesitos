"use client"

import { playSound } from "@/lib/click-sound"
import { useActionState, useState } from "react"
import { toast } from "sonner"

import { DateField } from "@/components/date-field"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Spinner } from "@/components/ui/spinner"
import { Segmented } from "@/components/segmented"
import { useActionSuccess } from "@/hooks/use-action-success"
import { formatIsoForDisplay, type IsoDate } from "@/lib/dates"
import { createExchange } from "@/server/actions/movements"

type Props = {
  buyRate: number | null
  sellRate: number | null
  today: IsoDate
}

export function ExchangeForm({ buyRate, sellRate, today }: Props) {
  const [state, action, pending] = useActionState(createExchange, null)
  const [direction, setDirection] = useState<"buy" | "sell">("buy")
  const [date, setDate] = useState<IsoDate>(today)

  const suggested = direction === "buy" ? buyRate : sellRate

  useActionSuccess(state, () => {
    playSound("success")
    toast.success("Cambio registrado")
  })

  return (
    <form action={action} className="w-full space-y-4 rounded-lg border p-4">
      <input type="hidden" name="direction" value={direction} />

      <Segmented
        label="Sentido de la operación"
        value={direction}
        onChange={setDirection}
        options={[
          { value: "buy", label: "Compra" },
          { value: "sell", label: "Venta" },
        ]}
      />

      <FieldGroup className="grid gap-3 sm:grid-cols-3">
        <Field>
          <FieldLabel htmlFor="date">Fecha</FieldLabel>
          <DateField
            id="date"
            hiddenName="date"
            value={date}
            onChange={setDate}
            ariaLabel={`Fecha: ${formatIsoForDisplay(date)}`}
            className="w-full justify-start font-normal"
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="usdCents">Dólares</FieldLabel>
          <InputGroup>
            <InputGroupAddon align="inline-start">US$</InputGroupAddon>
            <InputGroupInput id="usdCents" name="usdCents" inputMode="decimal" required />
          </InputGroup>
        </Field>

        <Field>
          <FieldLabel htmlFor="rate">Tipo de cambio</FieldLabel>
          <InputGroup>
            <InputGroupAddon align="inline-start">$</InputGroupAddon>
            {/* key fuerza el remonte para que el sugerido cambie al alternar. */}
            <InputGroupInput
              key={direction}
              id="rate"
              name="rate"
              inputMode="decimal"
              defaultValue={suggested ?? ""}
              required
            />
          </InputGroup>
        </Field>
      </FieldGroup>

      {!suggested && (
        <FieldDescription className="text-xs">
          No pudimos traer la cotización. Escribila a mano.
        </FieldDescription>
      )}

      {state && !state.ok && <p className="text-destructive text-sm">{state.message}</p>}

      <Button type="submit" disabled={pending}>
        {pending && <Spinner />}
        {pending ? "Guardando…" : "Registrar operación"}
      </Button>
    </form>
  )
}
