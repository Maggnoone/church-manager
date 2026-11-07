import { describe, expect, it } from "vitest";
import {
  buildConfirmandosPdfPresentation,
  buildEsperanzaPdfPresentation,
  buildPadrinosPdfPresentation,
} from "@/lib/directory-pdf";

type Styles = { fontStyle?: string; textColor?: [number, number, number] };

function styleOf(
  didParseCell: (data: {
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

describe("buildConfirmandosPdfPresentation", () => {
  const base = {
    dni: "123",
    fecha_nacimiento: null,
    telefono: "099 111",
    email: "ana@example.com",
    has_baptism: true,
    has_communion: false,
    grupos: { nombre: "Grupo A" },
    padrinos: null,
  };

  it("groups identity, contact and sacraments into readable multi-line cells", () => {
    const pdf = buildConfirmandosPdfPresentation([
      { ...base, full_name: "Ana Pérez", status: "activo" },
    ]);

    expect(pdf.columns).toEqual([
      "#",
      "Confirmando",
      "Contacto",
      "Grupo",
      "Padrino",
      "Sacramentos",
      "Estado",
    ]);
    expect(pdf.rows[0]).toEqual([
      "1",
      "Ana Pérez\nCI 123",
      "099 111\nana@example.com",
      "Grupo A",
      "Sin asignar",
      "Bautismo: Sí\nComunión: No",
      "Activo",
    ]);
  });

  it("summarises totals by status and carries the active filter as context", () => {
    const pdf = buildConfirmandosPdfPresentation(
      [
        { ...base, full_name: "A", status: "activo" },
        { ...base, full_name: "B", status: "confirmado" },
        { ...base, full_name: "C", status: "baja" },
      ],
      'Búsqueda: "a"',
    );

    expect(pdf.options.brandedAttendance.summary).toBe(
      "3 confirmandos · 1 activo · 0 aptos · 1 confirmado · 1 de baja",
    );
    expect(pdf.options.brandedAttendance.context).toBe('Búsqueda: "a"');
    expect(styleOf(pdf.didParseCell, 6, "Confirmado")).toEqual({
      fontStyle: "bold",
      textColor: [15, 118, 110],
    });
    expect(styleOf(pdf.didParseCell, 6, "Baja")).toEqual({
      fontStyle: "bold",
      textColor: [220, 38, 38],
    });
    expect(styleOf(pdf.didParseCell, 6, "Activo")).toEqual({});
  });
});

describe("buildPadrinosPdfPresentation", () => {
  it("lists ahijados and flags missing requirements", () => {
    const pdf = buildPadrinosPdfPresentation(
      [
        {
          id: "p1",
          full_name: "Luis",
          dni: null,
          telefono: null,
          email: null,
          parentesco: "Tío",
          has_confirmation: true,
          is_married_church: false,
        },
        {
          id: "p2",
          full_name: "Marta",
          dni: "9",
          telefono: "1",
          email: null,
          parentesco: null,
          has_confirmation: false,
          is_married_church: null,
        },
      ],
      new Map([["p1", ["Ana", "Beto"]]]),
    );

    expect(pdf.rows[0]).toEqual(["1", "Luis", "—", "Tío", "Ana\nBeto", "Sí", "No"]);
    expect(pdf.rows[1][4]).toBe("Sin asignar");
    expect(pdf.options.brandedAttendance.summary).toBe(
      "2 padrinos · 1 con confirmación · 1 sin confirmación · 1 sin ahijado",
    );
    expect(styleOf(pdf.didParseCell, 6, "No").textColor).toEqual([220, 38, 38]);
    expect(styleOf(pdf.didParseCell, 3, "No")).toEqual({});
  });
});

describe("buildEsperanzaPdfPresentation", () => {
  it("formats birth date with age and summarises active members", () => {
    const pdf = buildEsperanzaPdfPresentation([
      {
        full_name: "Rosa",
        dni: "5",
        fecha_nacimiento: "1960-01-15",
        telefono: null,
        email: "rosa@example.com",
        activo: false,
      },
    ]);

    expect(pdf.rows[0][3]).toMatch(/^15\/01\/1960\n\d+ años$/);
    expect(pdf.rows[0][4]).toBe("Inactivo");
    expect(pdf.options.brandedAttendance.summary).toBe("1 miembro · 0 activos · 1 inactivo");
    expect(pdf.options.orientation).toBe("landscape");
  });
});
