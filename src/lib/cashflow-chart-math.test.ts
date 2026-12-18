import { describe, expect, it } from "vitest"

import {
  buildCashflowChartSeries,
  computeBalanceDomain,
  computeBalanceGradientOffset,
  computeFlowDomain,
  computeNiceTicks,
  formatCashflowPeriodLabel,
  formatCashflowShortTick,
} from "@/lib/cashflow-chart-math"
import { formatAxisPesosCompact } from "@/lib/money"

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

describe("computeBalanceDomain y computeNiceTicks", () => {
  it("aplica zoom automático 1-2-5 cuando todos los saldos son positivos y min > 25% del max", () => {
    const domain = computeBalanceDomain([863_995, 1_106_982, 1_349_970, 1_031_266], 995_345)
    expect(domain[0]).toBeGreaterThan(0)
    expect(domain[0]).toBeLessThan(863_995)
    expect(domain[1]).toBeGreaterThan(1_349_970)

    const ticks = computeNiceTicks(domain)
    expect(ticks[0]).toBe(domain[0])
    expect(ticks[ticks.length - 1]).toBe(domain[1])
    expect(ticks.length).toBeGreaterThanOrEqual(3)
    expect(ticks.length).toBeLessThanOrEqual(6)

    // Ningún tick repetido al formatear en forma compacta
    const formatted = ticks.map(formatAxisPesosCompact)
    expect(new Set(formatted).size).toBe(formatted.length)
  })

  it("incluye siempre referenceValue ('Hoy') dentro del dominio visible", () => {
    const domain = computeBalanceDomain([1_100_000, 1_300_000], 850_000)
    expect(domain[0]).toBeLessThanOrEqual(850_000)
    expect(domain[1]).toBeGreaterThanOrEqual(1_300_000)
  })

  it("maneja serie plana positiva (span === 0) con ±15% alrededor del saldo", () => {
    const domain = computeBalanceDomain([1_000_000, 1_000_000])
    expect(domain[0]).toBeGreaterThan(0)
    expect(domain[0]).toBeLessThan(1_000_000)
    expect(domain[1]).toBeGreaterThan(1_000_000)
  })

  it("ancla en 0 cuando el mínimo cae por debajo o igual al 25% del máximo", () => {
    const domain = computeBalanceDomain([100_000, 500_000])
    expect(domain[0]).toBe(0)
    expect(domain[1]).toBeGreaterThanOrEqual(500_000)

    const ticks = computeNiceTicks(domain)
    expect(ticks[0]).toBe(0)
  })

  it("abarca 0 arriba cuando todos los saldos son <= 0", () => {
    const domain = computeBalanceDomain([-50_000, -300_000])
    expect(domain[0]).toBeLessThanOrEqual(-300_000)
    expect(domain[1]).toBe(0)

    const ticks = computeNiceTicks(domain)
    expect(ticks[ticks.length - 1]).toBe(0)
  })

  it("incluye 0 exacto cuando cruza cero y evita dominio degenerado en [0, 0] o vacío", () => {
    const cross = computeBalanceDomain([400_000, -142_000])
    expect(cross[0]).toBeLessThanOrEqual(-142_000)
    expect(cross[1]).toBeGreaterThanOrEqual(400_000)
    expect(computeNiceTicks(cross)).toContain(0)

    expect(computeBalanceDomain([0, 0])).toEqual([0, 1])
    expect(computeBalanceDomain([])).toEqual([0, 1])
  })

  it("computeFlowDomain arranca en 0 y redondea el techo a pasos 1-2-5", () => {
    expect(computeFlowDomain([])).toEqual([0, 1])
    expect(computeFlowDomain([0, 0])).toEqual([0, 1])
    const domain = computeFlowDomain([500_000, 1_900_000])
    expect(domain[0]).toBe(0)
    expect(domain[1]).toBeGreaterThanOrEqual(1_900_000)
    const ticks = computeNiceTicks(domain)
    expect(ticks[0]).toBe(0)
    expect(ticks[ticks.length - 1]).toBe(domain[1])
  })
})

describe("formatCashflowPeriodLabel y formatCashflowShortTick", () => {
  it("formatea meses YYYY-MM sin ambigüedad como \"Dic '26\", \"Ene '27\", \"May '27\"", () => {
    expect(formatCashflowPeriodLabel("2026-12", "dic 26")).toBe("Dic '26")
    expect(formatCashflowPeriodLabel("2027-01", "ene 27")).toBe("Ene '27")
    expect(formatCashflowPeriodLabel("2027-05", "may 27")).toBe("May '27")
  })

  it("conserva el label original para granularidad semanal", () => {
    expect(formatCashflowPeriodLabel("2026-11-15", "15/11 – 21/11")).toBe("15/11 – 21/11")
  })

  it("formatea ticks cortos mensuales con año solo en enero y semanales al inicio de semana", () => {
    expect(formatCashflowShortTick("2026-12", "dic 26")).toBe("Dic")
    expect(formatCashflowShortTick("2027-01", "ene 27")).toBe("Ene '27")
    expect(formatCashflowShortTick("2027-02", "feb 27")).toBe("Feb")
    expect(formatCashflowShortTick("2026-11-15", "15/11 – 21/11")).toBe("15/11")
  })
})

describe("buildCashflowChartSeries", () => {
  it("calcula minPoint, maxPoint, totales, areaBaseValue y zoom cuando los saldos son altos y positivos", () => {
    const series = buildCashflowChartSeries(
      [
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
      ],
      3_343_409_00,
    )

    expect(series.hasAnyInflows).toBe(false)
    expect(series.hasAnyOutflows).toBe(true)
    expect(series.hasAnyFlow).toBe(true)
    expect(series.goesNegative).toBe(false)
    expect(series.showsZeroLine).toBe(false)
    expect(series.balanceGradientOffset).toBe(1)
    expect(series.balanceDomain[0]).toBeGreaterThan(0)
    expect(series.balanceDomain[1]).toBeGreaterThanOrEqual(3_343_409)
    expect(series.areaBaseValue).toBe(series.balanceDomain[0])
    expect(series.minPoint?.key).toBe("2027-01")
    expect(series.maxPoint?.key).toBe("2026-12")
    expect(series.totalInflowsCents).toBe(0)
    expect(series.totalOutflowsCents).toBe(178_000_00)
    expect(series.totalNetCents).toBe(-178_000_00)
    expect(series.trailingZeroInflowRange).toBeNull()
    expect(series.points[0]?.periodLabel).toBe("Dic '26")
    expect(series.points[1]?.periodLabel).toBe("Ene '27")
    expect(series.points[0]?.shortLabel).toBe("Dic")
    expect(series.points[1]?.shortLabel).toBe("Ene '27")
    expect(series.points[0]?.ingresos).toBe(0)
    expect(series.points[0]?.egresos).toBe(62_000)
    expect(series.flowDomain[0]).toBe(0)
    expect(series.flowDomain[1]).toBeGreaterThanOrEqual(116_000)
    expect(series.flowTicks[0]).toBe(0)
  })

  it("detecta trailingZeroInflowRange cuando hay ingresos al inicio y >= 2 períodos finales sin ingresos", () => {
    const series = buildCashflowChartSeries([
      {
        key: "2027-01",
        label: "ene 27",
        inflowsCents: 500_000_00,
        outflowsCents: 200_000_00,
        closingCents: 1_300_000_00,
      },
      {
        key: "2027-02",
        label: "feb 27",
        inflowsCents: 500_000_00,
        outflowsCents: 250_000_00,
        closingCents: 1_550_000_00,
      },
      {
        key: "2027-03",
        label: "mar 27",
        inflowsCents: 0,
        outflowsCents: 100_000_00,
        closingCents: 1_450_000_00,
      },
      {
        key: "2027-04",
        label: "abr 27",
        inflowsCents: 0,
        outflowsCents: 100_000_00,
        closingCents: 1_350_000_00,
      },
      {
        key: "2027-05",
        label: "may 27",
        inflowsCents: 0,
        outflowsCents: 50_000_00,
        closingCents: 1_300_000_00,
      },
    ])

    expect(series.trailingZeroInflowRange).toEqual({
      count: 3,
      fromLabel: "Mar",
      toLabel: "May",
    })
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
    expect(series.totalNetCents).toBe(0)
  })

  it("maneja cruces a negativo con showsZeroLine y areaBaseValue = 0", () => {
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
    expect(series.showsZeroLine).toBe(true)
    expect(series.allNegative).toBe(false)
    expect(series.balanceGradientOffset).toBeCloseTo(0.5, 5)
    expect(series.areaBaseValue).toBe(0)
    expect(series.balanceTicks).toContain(0)
    expect(series.totalInflowsCents).toBe(12_450_000_00)
    expect(series.totalOutflowsCents).toBe(22_900_000_00)
    expect(series.totalNetCents).toBe(-10_450_000_00)
    expect(series.trailingZeroInflowRange).toBeNull()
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
    expect(allNeg.showsZeroLine).toBe(true)
    expect(allNeg.balanceGradientOffset).toBe(0)
    expect(allNeg.balanceDomain[1]).toBe(0)
    expect(allNeg.areaBaseValue).toBe(0)

    const empty = buildCashflowChartSeries([])
    expect(empty.points).toEqual([])
    expect(empty.hasAnyFlow).toBe(false)
    expect(empty.minPoint).toBeNull()
    expect(empty.maxPoint).toBeNull()
    expect(empty.balanceGradientOffset).toBe(1)
    expect(empty.balanceDomain).toEqual([0, 1])
    expect(empty.balanceTicks).toEqual([0, 1])
  })
})
