"use client"

import { useActionState, useEffect, useState } from "react"
import { useRouter } from "next/navigation"

import { DateField } from "@/components/date-field"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { useActionSuccess } from "@/hooks/use-action-success"
import { playSound } from "@/lib/click-sound"
import { formatIsoForDisplay, type IsoDate } from "@/lib/dates"
import type { ActionResult } from "@/server/actions/result"
import { saveSettings } from "@/server/actions/settings"

type Props = {
  defaults: {
    initialBalanceArs: string
    initialBalanceUsd: string
    initialBalanceDate: string
    preferredRate: string
  }
  redirectTo?: string
  submitLabel: string
  layout?: "stack" | "grid"
}

export function SettingsForm({ defaults, redirectTo, submitLabel, layout = "stack" }: Props) {
  const isGrid = layout === "grid"
  const router = useRouter()
  const [state, action, pending] = useActionState(saveSettings, null)
  const [initialBalanceDate, setInitialBalanceDate] = useState<IsoDate>(
    defaults.initialBalanceDate,
  )

  const [saved, setSaved] = useState(false)
  const [handledState, setHandledState] = useState<ActionResult | null>(null)
  if (state !== handledState) {
    setHandledState(state)
    setSaved(state?.ok === true)
  }

  function markDirty() {
    setSaved(false)
  }

  useActionSuccess(state, () => {
    playSound("success")
  })

  useEffect(() => {
    if (state?.ok && redirectTo) {
      router.push(redirectTo)
    }
  }, [state, redirectTo, router])

  return (
    <form action={action} className="space-y-3.5" onChange={markDirty}>
      <FieldGroup className={isGrid ? "gap-3.5" : "gap-4"}>
        <div className={isGrid ? "grid gap-3.5 sm:grid-cols-2" : "contents"}>
          <Field className="gap-1.5">
            <FieldLabel htmlFor="initialBalanceArs">¿Cuántos pesos tenés hoy?</FieldLabel>
            <InputGroup className={isGrid ? "h-9" : undefined}>
              <InputGroupAddon align="inline-start">$</InputGroupAddon>
              <InputGroupInput
                id="initialBalanceArs"
                name="initialBalanceArs"
                inputMode="decimal"
                defaultValue={defaults.initialBalanceArs}
                required
              />
            </InputGroup>
          </Field>

          <Field className="gap-1.5">
            <FieldLabel htmlFor="initialBalanceUsd">¿Y cuántos dólares?</FieldLabel>
            <InputGroup className={isGrid ? "h-9" : undefined}>
              <InputGroupAddon align="inline-start">US$</InputGroupAddon>
              <InputGroupInput
                id="initialBalanceUsd"
                name="initialBalanceUsd"
                inputMode="decimal"
                defaultValue={defaults.initialBalanceUsd}
                required
              />
            </InputGroup>
          </Field>
        </div>

        <div className={isGrid ? "grid gap-3.5 sm:grid-cols-2 sm:items-start" : "contents"}>
          <Field className="gap-1.5">
            <FieldLabel htmlFor="initialBalanceDate">¿Desde qué fecha?</FieldLabel>
            <DateField
              id="initialBalanceDate"
              hiddenName="initialBalanceDate"
              value={initialBalanceDate}
              onChange={(next) => {
                setInitialBalanceDate(next)
                markDirty()
              }}
              ariaLabel={`Desde qué fecha: ${formatIsoForDisplay(initialBalanceDate)}`}
              className={isGrid ? "h-9 w-full justify-start font-normal" : "w-full justify-start font-normal"}
            />
            <FieldDescription className="text-xs">
              Los movimientos anteriores a esta fecha no afectan tu saldo.
            </FieldDescription>
          </Field>

          <Field className="gap-1.5">
            <FieldLabel htmlFor="preferredRate">¿Qué dólar usás de referencia?</FieldLabel>
            {/* El div de más es el mismo truco que en la barra de filtros: en el
                HTML del servidor el Select deja un tercer hijo acá, y
                `space-y-1.5` se lo cobraba como aire de más hasta que
                hidrataba. Ver el comentario largo en `movement-filters.tsx`. */}
            <div>
              <Select
                name="preferredRate"
                defaultValue={defaults.preferredRate}
                items={{ blue: "Blue", oficial: "Oficial", mep: "MEP" }}
                onValueChange={markDirty}
              >
                <SelectTrigger id="preferredRate" className={isGrid ? "h-9 w-full" : "w-full"}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="blue">Blue</SelectItem>
                    <SelectItem value="oficial">Oficial</SelectItem>
                    <SelectItem value="mep">MEP</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <FieldDescription className="text-xs">
              Sólo se usa para precargar el tipo de cambio cuando registrás una compra o venta de dólares.
            </FieldDescription>
          </Field>
        </div>
      </FieldGroup>

      {state && !state.ok && <p className="text-destructive text-sm">{state.message}</p>}
      {/*
       * En /onboarding el éxito se ve porque la pantalla se va a /dashboard.
       * En /ajustes no hay `redirectTo`, así que sin esto guardar no producía
       * ninguna señal: el único feedback del formulario era el de error.
       *
       * Sale de `saved` y no de `state?.ok` para que se apague al primer
       * cambio: ver el comentario de arriba.
       */}
      {saved && !redirectTo && (
        <p className="text-pulse-green text-sm" role="status">
          Guardado.
        </p>
      )}

      <Button
        type="submit"
        size={isGrid ? "sm" : "default"}
        className={isGrid ? "h-9 w-full px-5 sm:w-auto" : "w-full"}
        disabled={pending}
      >
        {pending && <Spinner />}
        {pending ? "Guardando…" : submitLabel}
      </Button>
    </form>
  )
}
