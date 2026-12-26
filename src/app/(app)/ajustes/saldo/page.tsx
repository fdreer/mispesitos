import { Suspense } from "react"

import { AjustesFormSkeleton } from "@/components/page-skeletons"
import { SettingsForm } from "@/components/settings-form"
import { Card, CardContent } from "@/components/ui/card"
import { requireSettings } from "@/server/session"

async function SaldoBody() {
  const { settings } = await requireSettings()

  return (
    <SettingsForm
      defaults={{
        initialBalanceArs: String(settings.initialBalanceArsCents / 100),
        initialBalanceUsd: String(settings.initialBalanceUsdCents / 100),
        initialBalanceDate: settings.initialBalanceDate,
        preferredRate: settings.preferredRate,
      }}
      submitLabel="Guardar cambios"
      layout="grid"
    />
  )
}

export default function AjustesSaldoPage() {
  return (
    <div className="max-w-lg space-y-5">
      <header className="space-y-1">
        <h1 className="font-heading text-xl font-semibold tracking-tight text-paper">Saldo</h1>
        <p className="text-sm text-fog">
          Saldo inicial, fecha de corte y dólar de referencia para tus cálculos.
        </p>
      </header>

      <Card size="sm">
        <CardContent>
          <Suspense fallback={<AjustesFormSkeleton />}>
            <SaldoBody />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  )
}
