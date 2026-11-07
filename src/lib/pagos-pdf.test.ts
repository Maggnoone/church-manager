import { describe, expect, it } from "vitest";
import { formatCurrency } from "@/lib/format";
import { buildPagosPdfPresentation, pagoEstado } from "@/lib/pagos-pdf";

type Styles = { fontStyle?: string; textColor?: [number, number, number]; halign?: string };

const balances = [
  { full_name: "Ana", abonado: 1000, pendiente: 0, pct: 100 },
  { full_name: "Beto", abonado: 400, pendiente: 600, pct: 40 },
  { full_name: "Caro", abonado: 0, pendiente: 1000, pct: 0 },
];

function build(costoPorPersona = 1000) {
  return buildPagosPdfPresentation({
    title: "Estado de Pagos del Retiro",
    personLabel: "Confirmando",
    balances,
    costoPorPersona,
    totalRecaudado: 1400,
    metaTotal: 3000,
    pendienteTotal: 1600,
  });
}

function styleOf(rowIndex: number, columnIndex: number, text: string, section = "body") {
  const styles: Styles = {};
  build().didParseCell({
    column: { index: columnIndex },
    row: { index: rowIndex },
    section,
    cell: { text: [text], styles },
  });
  return styles;
}

describe("pagoEstado", () => {
  it("classifies paid, partial and unpaid balances", () => {
    expect(pagoEstado(balances[0], 1000)).toBe("Pagado");
    expect(pagoEstado(balances[1], 1000)).toBe("Parcial");
    expect(pagoEstado(balances[2], 1000)).toBe("Sin pagos");
  });

  it("does not report anyone as paid when no cost is configured", () => {
    expect(pagoEstado({ abonado: 0, pendiente: 0 }, 0)).toBe("—");
  });
});

describe("buildPagosPdfPresentation", () => {
  it("formats money, numbers rows and adds a status column", () => {
    const pdf = build();
    expect(pdf.columns).toEqual([
      "#",
      "Confirmando",
      "Total",
      "Abonado",
      "Pendiente",
      "Cumplimiento",
      "Estado",
    ]);
    expect(pdf.rows[1]).toEqual([
      "2",
      "Beto",
      formatCurrency(1000),
      formatCurrency(400),
      formatCurrency(600),
      "40%",
      "Parcial",
    ]);
    expect(pdf.options.brandedAttendance.summary).toBe(
      `Recaudado ${formatCurrency(1400)} de ${formatCurrency(3000)} · Pendiente ${formatCurrency(1600)} · 1 al día · 1 con pago parcial · 1 sin pagos`,
    );
  });

  it("highlights owed amounts and statuses, and right-aligns money", () => {
    expect(styleOf(0, 4, formatCurrency(0))).toEqual({ halign: "right" });
    expect(styleOf(1, 4, formatCurrency(600))).toEqual({
      halign: "right",
      fontStyle: "bold",
      textColor: [220, 38, 38],
    });
    expect(styleOf(0, 6, "Pagado").textColor).toEqual([15, 118, 110]);
    expect(styleOf(2, 6, "Sin pagos").textColor).toEqual([220, 38, 38]);
    expect(styleOf(1, 6, "Parcial")).toEqual({});
    expect(styleOf(0, 3, "Abonado", "head")).toEqual({ halign: "right" });
  });

  it("flags a missing cost in the header context", () => {
    const pdf = build(0);
    expect(pdf.rows[0][6]).toBe("—");
    expect(pdf.options.brandedAttendance.context).toBe("Costo no configurado");
  });
});
