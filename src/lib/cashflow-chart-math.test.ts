import { describe, expect, it } from "vitest"

import {
  buildCashflowChartSeries,
  computeBalanceDomain,
  computeBalanceGradientOffset,
  computeMicroBarPercent,
  formatCashflowShortTick,
} from "@/lib/cashflow-chart-math"

describe("computeBalanceGradientOffset", () => {
  it("devuelve 1 si el array está vacío o todos los saldos son >= 0", () => {
    expect(computeBalanceGradientOffset([])).toBe(1)
    expect(computeBalanceGradientOffset([0, 0])).toBe(1)
    expect(computeBalanceGradientOffset([100_000, 3_343_409, 2_780_000])).toBe(1)
  })

  it("devuelve 0 si todos los saldos son <= 0 con algún negativo", () => {
    expect(computeBalanceGradientOffset([-50_000, -200_000])).toBe(0)
    expect(computeBalanceGradientOffset([0, -100_000])).toBe(0)
  })

  it("calcula el punto exacto de cruce por cero cuando alterna signo", () => {
    expect(computeBalanceGradientOffset([400_000, -100_000])).toBeCloseTo(0.8, 5)
    expect(computeBalanceGradientOffset([12_450_000, -12_450_000])).toBeCloseTo(0.5, 5)
  })
})

describe("computeBalanceDomain", () => {
  it("ancla en 0 cuando todos los saldos son >= 0", () => {
    expect(computeBalanceDomain([2_780_000, 3_343_409])).toEqual([0, "auto"])
    expect(computeBalanceDomain([0, 500_000])).toEqual([0, "auto"])
  })

  it("abarca 0 arriba cuando todos los saldos son <= 0", () => {
    expect(computeBalanceDomain([-50_000, -300_000])).toEqual(["auto", 0])
  })

  it("usa dominio automático cuando cruza cero y evita dominio degenerado en [0, 0]", () => {
    expect(computeBalanceDomain([400_000, -142_000])).toEqual(["auto", "auto"])
    expect(computeBalanceDomain([0, 0])).toEqual([0, 1])
    expect(computeBalanceDomain([])).toEqual([0, 1])
  })
})

describe("formatCashflowShortTick", () => {
  it("formatea meses YYYY-MM con año abreviado solo en enero", () => {
    expect(formatCashflowShortTick("2026-12", "dic 26")).toBe("Dic")
    expect(formatCashflowShortTick("2027-01", "ene 27")).toBe("Ene '27")
    expect(formatCashflowShortTick("2027-02", "feb 27")).toBe("Feb")
  })

  it("acorta etiquetas semanales al inicio de la semana", () => {
    expect(formatCashflowShortTick("2026-11-15", "15/11 – 21/11")).toBe("15/11")
  })
})

describe("computeMicroBarPercent", () => {
  it("devuelve 0 sin monto y escala proporcionalmente con piso visual del 4%", () => {
    expect(computeMicroBarPercent(0, 100_000)).toBe(0)
    expect(computeMicroBarPercent(100_000, 0)).toBe(0)
    expect(computeMicroBarPercent(1, 1_000_000)).toBe(4)
    expect(computeMicroBarPercent(50_000, 100_000)).toBe(50)
    expect(computeMicroBarPercent(100_000, 100_000)).toBe(100)
  })
})

describe("buildCashflowChartSeries", () => {
  it("detecta modo solo-salidas cuando Entra = 0 en todos los meses", () => {
    const series = buildCashflowChartSeries([
      {
        key: "2026-12",
        label: "dic 26",
        inflowsCents: 0,
        outflowsCents: 62_000_00,
        closingCents: 3_281_409_00,
      },
      {
        key: "2027-01",
        label: "ene 27",
        inflowsCents: 0,
        outflowsCents: 116_000_00,
        closingCents: 3_165_409_00,
      },
    ])

    expect(series.hasAnyInflows).toBe(false)
    expect(series.hasAnyOutflows).toBe(true)
    expect(series.hasAnyFlow).toBe(true)
    expect(series.goesNegative).toBe(false)
    expect(series.balanceDomain).toEqual([0, "auto"])
    expect(series.balanceGradientOffset).toBe(1)
    expect(series.points[0]?.shortLabel).toBe("Dic")
    expect(series.points[1]?.shortLabel).toBe("Ene '27")
    expect(series.points[1]?.salidasPos).toBe(116_000)
    expect(series.points[1]?.salidasNeg).toBe(-116_000)
  })

  it("detecta ausencia total de flujo cuando Entra = 0 y Sale = 0", () => {
    const series = buildCashflowChartSeries([
      {
        key: "2026-12",
        label: "dic 26",
        inflowsCents: 0,
        outflowsCents: 0,
        closingCents: 1_500_000_00,
      },
    ])

    expect(series.hasAnyFlow).toBe(false)
    expect(series.hasAnyInflows).toBe(false)
    expect(series.hasAnyOutflows).toBe(false)
    expect(series.maxFlowCents).toBe(0)
  })

  it("maneja cruces a negativo y montos de 8 dígitos", () => {
    const series = buildCashflowChartSeries([
      {
        key: "2026-12",
        label: "dic 26",
        inflowsCents: 12_450_000_00,
        outflowsCents: 2_000_000_00,
        closingCents: 10_450_000_00,
      },
      {
        key: "2027-01",
        label: "ene 27",
        inflowsCents: 0,
        outflowsCents: 20_900_000_00,
        closingCents: -10_450_000_00,
      },
    ])

    expect(series.hasAnyInflows).toBe(true)
    expect(series.goesNegative).toBe(true)
    expect(series.allNegative).toBe(false)
    expect(series.balanceGradientOffset).toBeCloseTo(0.5, 5)
    expect(series.balanceDomain).toEqual(["auto", "auto"])
    expect(series.maxInflowCents).toBe(12_450_000_00)
    expect(series.maxOutflowCents).toBe(20_900_000_00)
  })

  it("maneja todos los meses negativos y array vacío", () => {
    const allNeg = buildCashflowChartSeries([
      {
        key: "2026-12",
        label: "dic 26",
        inflowsCents: 0,
        outflowsCents: 50_000_00,
        closingCents: -50_000_00,
      },
      {
        key: "2027-01",
        label: "ene 27",
        inflowsCents: 0,
        outflowsCents: 50_000_00,
        closingCents: -100_000_00,
      },
    ])
    expect(allNeg.allNegative).toBe(true)
    expect(allNeg.balanceGradientOffset).toBe(0)
    expect(allNeg.balanceDomain).toEqual(["auto", 0])

    const empty = buildCashflowChartSeries([])
    expect(empty.points).toEqual([])
    expect(empty.hasAnyFlow).toBe(false)
    expect(empty.balanceGradientOffset).toBe(1)
    expect(empty.balanceDomain).toEqual([0, 1])
  })
})
