import { describe, expect, it } from "vitest";
import { formatCurrency } from "@/lib/format";
import {
  buildAptosConfirmadosPdfPresentation,
  buildHistorialPagosPdfPresentation,
  buildPendientesAptitudPdfPresentation,
  buildSinBautismoPdfPresentation,
} from "@/lib/reportes-pdf";

type Styles = { fontStyle?: string; textColor?: [number, number, number]; halign?: string };

const base = {
  dni: "123",
  fecha_nacimiento: null,
  telefono: "099 111",
  email: null,
  contacto_padres: null,
  fecha_confirmacion: null,
  has_baptism: true,
  has_communion: true,
  status: "activo",
  grupos: { nombre: "Grupo A" },
  padrinos: { full_name: "Luis" },
};

function styleOf(
  didParseCell: (d: {
    column: { index: number };
    section?: string;
    cell: { text: string[]; styles: Styles };
  }) => void,
  index: number,
  text: string,
) {
  const styles: Styles = {};
  didParseCell({ column: { index }, section: "body", cell: { text: [text], styles } });
  return styles;
}

describe("buildPendientesAptitudPdfPresentation", () => {
  it("marks missing requirements and counts them in the summary", () => {
    const pdf = buildPendientesAptitudPdfPresentation([
      { ...base, full_name: "Ana", contacto_padres: "098 222" },
      { ...base, full_name: "Beto", has_baptism: false, has_communion: false, padrinos: null },
    ]);

    expect(pdf.rows[0]).toEqual([
      "1",
      "Ana\nCI 123",
      "Padres: 098 222\n099 111",
      "Grupo A",
      "Luis",
      "Sí",
      "Sí",
    ]);
    expect(pdf.rows[1].slice(4)).toEqual(["Sin asignar", "Falta", "Falta"]);
    expect(pdf.options.brandedAttendance.summary).toBe(
      "2 pendientes · 1 sin bautismo · 1 sin comunión · 1 sin padrino",
    );
    expect(styleOf(pdf.didParseCell, 5, "Falta").textColor).toEqual([220, 38, 38]);
    expect(styleOf(pdf.didParseCell, 4, "Sin asignar").textColor).toEqual([220, 38, 38]);
  });
});

describe("buildAptosConfirmadosPdfPresentation", () => {
  it("formats the confirmation date and labels the status", () => {
    const pdf = buildAptosConfirmadosPdfPresentation([
      { ...base, full_name: "Ana", status: "confirmado", fecha_confirmacion: "2026-10-04" },
      { ...base, full_name: "Beto", status: "apto" },
    ]);

    expect(pdf.rows[0].slice(4)).toEqual(["04/10/2026", "Confirmado"]);
    expect(pdf.rows[1].slice(4)).toEqual(["—", "Apto"]);
    expect(pdf.options.brandedAttendance.summary).toBe("2 confirmandos · 1 apto · 1 confirmado");
  });
});

describe("buildSinBautismoPdfPresentation", () => {
  it("counts confirmandos without any way to contact them", () => {
    const pdf = buildSinBautismoPdfPresentation([
      { ...base, full_name: "Ana", has_baptism: false },
      { ...base, full_name: "Beto", has_baptism: false, telefono: null },
    ]);

    expect(pdf.rows[1][2]).toBe("—");
    expect(pdf.options.brandedAttendance.summary).toBe(
      "2 confirmandos sin bautismo · 1 sin datos de contacto",
    );
  });
});

describe("buildHistorialPagosPdfPresentation", () => {
  it("formats dates, methods and amounts and totals by method", () => {
    const pdf = buildHistorialPagosPdfPresentation(
      [
        {
          fecha: "2026-10-05",
          monto: "5000",
          metodo: "efectivo",
          referencia: null,
          confirmandos: { full_name: "Ana" },
        },
        {
          fecha: "2026-10-01",
          monto: 3000,
          metodo: "transferencia",
          referencia: "TX1",
          confirmandos: null,
        },
      ],
      "Retiro",
    );

    expect(pdf.rows[0]).toEqual(["1", "05/10/2026", "Ana", "Efectivo", "—", formatCurrency(5000)]);
    expect(pdf.rows[1].slice(2, 5)).toEqual(["—", "Transferencia", "TX1"]);
    expect(pdf.options.brandedAttendance.summary).toBe(
      `Total ${formatCurrency(8000)} · 2 pagos · Efectivo ${formatCurrency(5000)} · Transferencia ${formatCurrency(3000)}`,
    );
    expect(pdf.options.brandedAttendance.context).toBe("Retiro");
    expect(styleOf(pdf.didParseCell, 5, "x").halign).toBe("right");
  });
});
