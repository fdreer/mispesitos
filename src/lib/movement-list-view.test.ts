import { describe, expect, it } from "vitest"

import {
  effectiveInstallmentDate,
  effectiveMovementDate,
  formatCurrencyBucket,
  groupMovementsByDay,
  installmentStatus,
  lastPaidInstallment,
  nextUnpaidInstallment,
  naturalDir,
  pluralize,
  sumFilterTotals,
} from "@/lib/movement-list-view"

const HOY = "2026-11-05"

describe("pluralize", () => {
  it("usa singular sólo para 1", () => {
    expect(pluralize(1, "pendiente", "pendientes")).toBe("1 pendiente")
    expect(pluralize(0, "pendiente", "pendientes")).toBe("0 pendientes")
    expect(pluralize(2, "vencida", "vencidas")).toBe("2 vencidas")
  })
})

describe("sumFilterTotals y formatCurrencyBucket", () => {
  it("suma pendiente, vencido y pagado por moneda", () => {
    const sum = sumFilterTotals({
      pending: { arsCents: 100_00, usdCents: 10_00 },
      overdue: { arsCents: 200_00, usdCents: 0 },
      paid: { arsCents: 300_00, usdCents: 25_00 },
    })
    expect(sum).toEqual({ arsCents: 600_00, usdCents: 35_00 })
    expect(formatCurrencyBucket(sum).replace(/\u00a0/g, " ")).toBe("$ 600,00 + US$ 35,00")
  })

  it("formatea $ 0,00 cuando ambas monedas son cero", () => {
    expect(formatCurrencyBucket({ arsCents: 0, usdCents: 0 }).replace(/\u00a0/g, " ")).toBe("$ 0,00")
  })
})

describe("groupMovementsByDay", () => {
  it("agrupa por día con etiquetas Hoy, Ayer y fecha y calcula el neto por moneda", () => {
    const items = [
      { id: "1", date: "2026-11-05", amountCents: 100_000, currency: "ARS", kind: "income" },
      { id: "2", date: "2026-11-05", amountCents: 35_000, currency: "ARS", kind: "expense" },
      { id: "3", date: "2026-11-04", amountCents: 50_00, currency: "USD", kind: "expense" },
      { id: "4", date: "2025-12-20", amountCents: 20_000, currency: "ARS", kind: "expense" },
    ]

    const groups = groupMovementsByDay(items, HOY)
    expect(
      groups.map((g) => ({
        key: g.key,
        label: g.label,
        arsCents: g.arsCents,
        usdCents: g.usdCents,
        hasArs: g.hasArs,
        hasUsd: g.hasUsd,
        ids: g.items.map((i) => i.id),
      })),
    ).toEqual([
      {
        key: "2026-11-05",
        label: "Hoy",
        arsCents: 65_000,
        usdCents: 0,
        hasArs: true,
        hasUsd: false,
        ids: ["1", "2"],
      },
      {
        key: "2026-11-04",
        label: "Ayer",
        arsCents: 0,
        usdCents: -50_00,
        hasArs: false,
        hasUsd: true,
        ids: ["3"],
      },
      {
        key: "2025-12-20",
        label: "20/12/2025",
        arsCents: -20_000,
        usdCents: 0,
        hasArs: true,
        hasUsd: false,
        ids: ["4"],
      },
    ])
  })

  it("permite agrupar por fecha efectiva (pago/vencimiento) usando getDate", () => {
    const items = [
      { id: "c1", date: "2026-10-01", paid: true, paidDate: "2026-11-05", dueDate: "2026-11-10", amountCents: 10_000, currency: "ARS", kind: "expense" },
      { id: "c2", date: "2026-10-01", paid: false, paidDate: null, dueDate: "2026-11-04", amountCents: 5_000, currency: "ARS", kind: "expense" },
    ]
    const groups = groupMovementsByDay(items, HOY, effectiveInstallmentDate)
    expect(groups.map((g) => ({ key: g.key, label: g.label, arsCents: g.arsCents }))).toEqual([
      { key: "2026-11-05", label: "Hoy", arsCents: -10_000 },
      { key: "2026-11-04", label: "Ayer", arsCents: -5_000 },
    ])
    expect(installmentStatus(items[0], HOY)).toBe("paid")
    expect(installmentStatus(items[1], HOY)).toBe("overdue")
    expect(installmentStatus({ paid: false, dueDate: "2026-11-05" }, HOY)).toBe("pending")
    expect(naturalDir("effectiveDate")).toBe("desc")
  })
})

describe("nextUnpaidInstallment / lastPaidInstallment / effectiveMovementDate", () => {
  it("elige próxima impaga, último pago o fecha de operación según corresponda", () => {
    const parcial = [
      { id: "1", number: 1, paid: true, paidDate: "2026-10-05", dueDate: "2026-10-10" },
      { id: "3", number: 3, paid: false, paidDate: null, dueDate: "2026-12-10" },
      { id: "2", number: 2, paid: false, paidDate: null, dueDate: "2026-11-10" },
    ]
    expect(nextUnpaidInstallment(parcial)?.id).toBe("2")
    expect(lastPaidInstallment(parcial)?.id).toBe("1")
    expect(effectiveMovementDate({ date: "2026-09-20", installments: parcial })).toBe("2026-11-10")

    const saldado = [
      { id: "1", number: 1, paid: true, paidDate: "2026-10-05", dueDate: "2026-10-10" },
      { id: "2", number: 2, paid: true, paidDate: "2026-11-02", dueDate: "2026-11-10" },
    ]
    expect(nextUnpaidInstallment(saldado)).toBeNull()
    expect(lastPaidInstallment(saldado)?.id).toBe("2")
    expect(effectiveMovementDate({ date: "2026-09-20", installments: saldado })).toBe("2026-11-02")

    expect(effectiveMovementDate({ date: "2026-09-20", installments: [] })).toBe("2026-09-20")
  })
})
