import { describe, it, expect } from "vitest"
import {
  roundCents,
  convertToArs,
  formatAxisPesos,
  formatAxisPesosCompact,
  formatAmountInput,
  formatMoney,
  parseAmountToCents,
  parseDecimalInput,
} from "@/lib/money"

describe("roundCents", () => {
  it("redondea al entero más cercano", () => {
    expect(roundCents(10.4)).toBe(10)
    expect(roundCents(10.6)).toBe(11)
  })

  it("redondea el medio hacia arriba", () => {
    expect(roundCents(10.5)).toBe(11)
  })

  it("en negativos redondea el medio hacia +Infinito, no lejos de cero", () => {
    expect(roundCents(-10.5)).toBe(-10)
  })
})

describe("convertToArs", () => {
  it("convierte centavos de dólar a centavos de peso", () => {
    expect(convertToArs(10_000, 1450)).toBe(14_500_000)
  })

  it("redondea al centavo cuando el TC tiene decimales", () => {
    expect(convertToArs(1, 1234.5678)).toBe(1235)
  })

  it("devuelve cero cuando no hay dólares", () => {
    expect(convertToArs(0, 1450)).toBe(0)
  })
})

describe("formatMoney", () => {
  it("formatea pesos en es-AR", () => {
    expect(formatMoney(14_500_000, "ARS")).toBe("$ 145.000,00")
  })

  it("formatea dólares", () => {
    expect(formatMoney(10_000, "USD")).toBe("US$ 100,00")
  })

  it("formatea negativos", () => {
    expect(formatMoney(-5000, "ARS")).toBe("-$ 50,00")
  })
})

describe("formatAxisPesos", () => {
  it("separa los miles como el resto de la app, sin símbolo ni decimales", () => {
    expect(formatAxisPesos(1_200_000)).toBe("1.200.000")
    expect(formatAxisPesos(0)).toBe("0")
  })

  it("recorta los decimales que trae la división por 100", () => {
    expect(formatAxisPesos(1234.56)).toBe("1.235")
  })

  it("formatea negativos: la proyección puede quedar bajo cero", () => {
    expect(formatAxisPesos(-45_000)).toBe("-45.000")
  })
})

describe("formatAxisPesosCompact", () => {
  it("abrevia millones en formato es-AR sin decimal innecesario", () => {
    expect(formatAxisPesosCompact(3_400_000)).toBe("3,4M")
    expect(formatAxisPesosCompact(1_000_000)).toBe("1M")
    expect(formatAxisPesosCompact(-2_500_000)).toBe("-2,5M")
  })

  it("abrevia miles con k", () => {
    expect(formatAxisPesosCompact(120_000)).toBe("120k")
    expect(formatAxisPesosCompact(1_500)).toBe("1,5k")
    expect(formatAxisPesosCompact(-45_000)).toBe("-45k")
  })

  it("deja los montos chicos sin sufijo", () => {
    expect(formatAxisPesosCompact(850)).toBe("850")
    expect(formatAxisPesosCompact(0)).toBe("0")
  })
})

describe("parseAmountToCents", () => {
  it("rechaza texto no numérico", () => {
    expect(parseAmountToCents("abc")).toBeNull()
    expect(parseAmountToCents("")).toBeNull()
  })

  it("rechaza literales numéricos de JS que no son un importe tipeado (hex, exponencial, binario)", () => {
    expect(parseAmountToCents("0x1F")).toBeNull()
    expect(parseAmountToCents("1e3")).toBeNull()
    expect(parseAmountToCents("0b101")).toBeNull()
  })

  it("rechaza valores que superan el rango seguro de enteros", () => {
    expect(parseAmountToCents("99999999999999999")).toBeNull()
  })

  it("acepta signo negativo (el rechazo de negativos queda para Zod .positive() en la Server Action)", () => {
    expect(parseAmountToCents("-1500")).toBe(-150_000)
  })

  it("sigue aceptando los formatos reales que tipean usuarios argentinos", () => {
    expect(parseAmountToCents("1.234,56")).toBe(123_456)
    expect(parseAmountToCents("1234.56")).toBe(123_456)
    expect(parseAmountToCents("1500")).toBe(150_000)
    expect(parseAmountToCents("1.500")).toBe(150_000)
    expect(parseAmountToCents(" 250 ")).toBe(25_000)
    expect(parseAmountToCents("0,01")).toBe(1)
  })

  it("sin coma, un punto seguido de tres dígitos es separador de miles", () => {
    expect(parseAmountToCents("1.500")).toBe(150_000)
    expect(parseAmountToCents("1.234.567")).toBe(123_456_700)
    expect(parseAmountToCents("-2.000")).toBe(-200_000)
  })

  it("sin coma, un punto que no separa miles sigue siendo decimal", () => {
    expect(parseAmountToCents("1234.56")).toBe(123_456)
    expect(parseAmountToCents("0.5")).toBe(50)
    expect(parseAmountToCents("12.3456")).toBe(1_235)
  })

  it("con los dos separadores, el último es el decimal", () => {
    expect(parseAmountToCents("1,234.56")).toBe(123_456)
    expect(parseAmountToCents("1,234,567.89")).toBe(123_456_789)
    expect(parseAmountToCents("1.234,56")).toBe(123_456)
    expect(parseAmountToCents("1.234.567,89")).toBe(123_456_789)
  })

  it("sin punto, VARIAS comas son separadores de miles: no hay otra lectura posible", () => {
    expect(parseAmountToCents("1,234,567")).toBe(123_456_700)
    expect(parseAmountToCents("12,345,678")).toBe(1_234_567_800)
    expect(parseAmountToCents("-2,000,000")).toBe(-200_000_000)
  })

  it("una sola coma sigue siendo el separador decimal, que es como se escribe acá", () => {
    expect(parseAmountToCents("1,234")).toBe(123)
    expect(parseAmountToCents("1,5")).toBe(150)
    expect(parseAmountToCents("250,75")).toBe(25_075)
  })

  it("rechaza mezclas de puntos y comas que no son ningún formato, en vez de inventar un importe", () => {
    expect(parseAmountToCents("1.234,56.78")).toBeNull()
    expect(parseAmountToCents("1,234.567.89")).toBeNull()
    expect(parseAmountToCents("1,50.5")).toBeNull()
    expect(parseAmountToCents("1.5,50")).toBeNull()
  })

  it("acepta hasta el máximo entero seguro y rechaza el centavo siguiente", () => {
    expect(parseAmountToCents("90071992547409.91")).toBe(Number.MAX_SAFE_INTEGER)
    expect(parseAmountToCents("90071992547409.92")).toBeNull()
  })

  it("rechaza separadores de miles que no agrupan de a tres", () => {
    expect(parseAmountToCents("1.23.456")).toBeNull()
    expect(parseAmountToCents("12,34,567")).toBeNull()
  })

  it("rechaza espacios y símbolos adentro del número", () => {
    expect(parseAmountToCents("1 500")).toBeNull()
    expect(parseAmountToCents("1 500")).toBeNull()
    expect(parseAmountToCents("$1500")).toBeNull()
    expect(parseAmountToCents("1500,-")).toBeNull()
    expect(parseAmountToCents("１５００")).toBeNull()
  })
})

describe("parseDecimalInput", () => {
  it("lee el mismo decimal escrito en formato argentino, inglés o plano", () => {
    expect(parseDecimalInput("1.234,56")).toBe(1234.56)
    expect(parseDecimalInput("1,234.56")).toBe(1234.56)
    expect(parseDecimalInput("1234.56")).toBe(1234.56)
  })

  it("un tipo de cambio escrito como se escribe acá vale lo que dice", () => {
    expect(parseDecimalInput("1.450")).toBe(1450)
    expect(parseDecimalInput("1.450,50")).toBe(1450.5)
    expect(parseDecimalInput("1450,50")).toBe(1450.5)
  })

  it("no arrastra el redondeo al centavo: devuelve el decimal tal cual", () => {
    expect(parseDecimalInput("1234,5678")).toBe(1234.5678)
  })

  it("rechaza lo que Number() aceptaría pero nadie tipea", () => {
    expect(parseDecimalInput("1e3")).toBeNull()
    expect(parseDecimalInput("0x1F")).toBeNull()
    expect(parseDecimalInput("Infinity")).toBeNull()
    expect(parseDecimalInput("")).toBeNull()
    expect(parseDecimalInput("   ")).toBeNull()
  })
})

describe("formatAmountInput", () => {
  it("separa los miles mientras se tipea", () => {
    expect(formatAmountInput("1500000", "150000")).toBe("1.500.000")
    expect(formatAmountInput("1.5000", "1.500")).toBe("15.000")
  })

  it("respeta la coma decimal con dos decimales como mucho", () => {
    expect(formatAmountInput("1.500,", "1.500")).toBe("1.500,")
    expect(formatAmountInput("1.500,505", "1.500,50")).toBe("1.500,50")
  })

  it("un punto tipeado al final es la tecla decimal", () => {
    expect(formatAmountInput("12.", "12")).toBe("12,")
  })

  it("borrar un dígito vuelve a agrupar, sin leer el punto como decimal", () => {
    expect(formatAmountInput("12.34", "12.345")).toBe("1.234")
  })

  it("un texto pegado se lee en cualquier formato", () => {
    expect(formatAmountInput("1,234.56")).toBe("1.234,56")
    expect(formatAmountInput("1234.5")).toBe("1.234,50")
    expect(formatAmountInput("1.500")).toBe("1.500")
  })

  it("lo que sale lo vuelve a leer parseAmountToCents", () => {
    expect(parseAmountToCents(formatAmountInput("1234567,8", "1234567,"))).toBe(1_234_567_80)
  })

  it("descarta lo que no es número", () => {
    expect(formatAmountInput("$ 12a", "$ 1")).toBe("12")
    expect(formatAmountInput("", "1")).toBe("")
  })
})
