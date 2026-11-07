import { calculateAge, formatDate } from "./format";

/**
 * Builds the branded PDF presentation (same look as the attendance reports) for
 * the directory listings: Confirmandos, Padrinos and Miembros de Esperanza.
 *
 * Layout rules shared by the three reports so they read the same way:
 * - `#` column to count and reference rows on paper.
 * - Identity first: name on the first line, CI (and age when known) below.
 * - Contact grouped in one column: phone on top, email below.
 * - Status-like columns go last and are highlighted (bold teal / bold red).
 * - A summary box with the totals that matter for each list.
 */

type Rgb = [number, number, number];

export const TEAL_DARK: Rgb = [15, 118, 110];
export const RED: Rgb = [220, 38, 38];
const MUTED: Rgb = [92, 117, 112];

export type CellData = {
  column: { index: number };
  row?: { index: number };
  section?: string;
  cell: { text: string[]; styles: { fontStyle?: string; textColor?: Rgb; halign?: string } };
};

export type DirectoryPdfPresentation = {
  title: string;
  columns: string[];
  rows: string[][];
  subtitle: string;
  didParseCell: (data: CellData) => void;
  options: {
    brandedAttendance: { summary: string; context?: string };
    columnStyles: Record<number, Record<string, unknown>>;
    orientation?: "portrait" | "landscape";
  };
};

export const INDEX_COLUMN_STYLE = { cellWidth: 9, halign: "center", textColor: MUTED };

export function lines(...parts: (string | null | undefined | false)[]): string {
  return parts.filter((p): p is string => !!p && p.trim() !== "").join("\n");
}

export function plural(n: number, singular: string, pluralForm: string) {
  return `${n} ${n === 1 ? singular : pluralForm}`;
}

export function identity(name: string, dni: string | null, birthDate?: string | null) {
  const age = calculateAge(birthDate);
  const meta = [dni?.trim() ? `CI ${dni.trim()}` : null, age !== null ? `${age} años` : null]
    .filter(Boolean)
    .join(" · ");
  return lines(name, meta);
}

export function contact(telefono: string | null, email: string | null) {
  return lines(telefono, email) || "—";
}

/** Highlights cells by exact text: `bold` → bold teal, `alert` → bold red. */
export function highlightCells(columnIndexes: number[], bold: string[], alert: string[]) {
  return (data: CellData) => {
    if (data.section && data.section !== "body") return;
    if (!columnIndexes.includes(data.column.index)) return;
    const text = data.cell.text.join(" ").trim();
    if (bold.includes(text)) {
      data.cell.styles.fontStyle = "bold";
      data.cell.styles.textColor = TEAL_DARK;
    } else if (alert.includes(text)) {
      data.cell.styles.fontStyle = "bold";
      data.cell.styles.textColor = RED;
    }
  };
}

/* ── Confirmandos ── */

export const CONFIRMANDO_STATUS_LABEL: Record<string, string> = {
  activo: "Activo",
  apto: "Apto",
  confirmado: "Confirmado",
  baja: "Baja",
};

export type ConfirmandoPdfRow = {
  full_name: string;
  dni: string | null;
  fecha_nacimiento: string | null;
  telefono: string | null;
  email: string | null;
  has_baptism: boolean;
  has_communion: boolean;
  status: string;
  grupos?: { nombre: string | null } | null;
  padrinos?: { full_name: string | null } | null;
};

export function buildConfirmandosPdfPresentation(
  confirmandos: ConfirmandoPdfRow[],
  filterLabel?: string,
): DirectoryPdfPresentation {
  const count = (status: string) => confirmandos.filter((c) => c.status === status).length;

  return {
    title: "Listado de Confirmandos",
    columns: ["#", "Confirmando", "Contacto", "Grupo", "Padrino", "Sacramentos", "Estado"],
    rows: confirmandos.map((c, i) => [
      String(i + 1),
      identity(c.full_name, c.dni, c.fecha_nacimiento),
      contact(c.telefono, c.email),
      c.grupos?.nombre ?? "—",
      c.padrinos?.full_name ?? "Sin asignar",
      lines(
        `Bautismo: ${c.has_baptism ? "Sí" : "No"}`,
        `Comunión: ${c.has_communion ? "Sí" : "No"}`,
      ),
      CONFIRMANDO_STATUS_LABEL[c.status] ?? c.status,
    ]),
    subtitle: `Ordenado alfabéticamente · ${plural(confirmandos.length, "registro", "registros")}`,
    didParseCell: highlightCells([6], ["Confirmado", "Apto"], ["Baja"]),
    options: {
      brandedAttendance: {
        summary: [
          plural(confirmandos.length, "confirmando", "confirmandos"),
          plural(count("activo"), "activo", "activos"),
          plural(count("apto"), "apto", "aptos"),
          plural(count("confirmado"), "confirmado", "confirmados"),
          `${count("baja")} de baja`,
        ].join(" · "),
        context: filterLabel,
      },
      columnStyles: {
        0: INDEX_COLUMN_STYLE,
        1: { cellWidth: 62 },
        2: { cellWidth: 55 },
        5: { cellWidth: 32 },
        6: { cellWidth: 26 },
      },
      orientation: "landscape",
    },
  };
}

/* ── Padrinos ── */

export type PadrinoPdfRow = {
  id: string;
  full_name: string;
  dni: string | null;
  telefono: string | null;
  email: string | null;
  parentesco: string | null;
  has_confirmation: boolean;
  is_married_church: boolean | null;
};

export function buildPadrinosPdfPresentation(
  padrinos: PadrinoPdfRow[],
  ahijadosByPadrino: Map<string, string[]>,
): DirectoryPdfPresentation {
  const confirmed = padrinos.filter((p) => p.has_confirmation).length;
  const withoutAhijado = padrinos.filter((p) => !ahijadosByPadrino.get(p.id)?.length).length;

  return {
    title: "Listado de Padrinos",
    columns: [
      "#",
      "Padrino / Madrina",
      "Contacto",
      "Parentesco",
      "Ahijado(s)",
      "Confirmado",
      "Casado Iglesia",
    ],
    rows: padrinos.map((p, i) => [
      String(i + 1),
      identity(p.full_name, p.dni),
      contact(p.telefono, p.email),
      p.parentesco?.trim() || "—",
      ahijadosByPadrino.get(p.id)?.join("\n") || "Sin asignar",
      p.has_confirmation ? "Sí" : "No",
      p.is_married_church ? "Sí" : "No",
    ]),
    subtitle: `Ordenado alfabéticamente · ${plural(padrinos.length, "registro", "registros")}`,
    didParseCell: highlightCells([5, 6], ["Sí"], ["No"]),
    options: {
      brandedAttendance: {
        summary: [
          plural(padrinos.length, "padrino", "padrinos"),
          `${confirmed} con confirmación`,
          `${padrinos.length - confirmed} sin confirmación`,
          `${withoutAhijado} sin ahijado`,
        ].join(" · "),
      },
      columnStyles: {
        0: INDEX_COLUMN_STYLE,
        1: { cellWidth: 62 },
        2: { cellWidth: 55 },
        5: { cellWidth: 26, halign: "center" },
        6: { cellWidth: 30, halign: "center" },
      },
      orientation: "landscape",
    },
  };
}

/* ── Miembros de Esperanza ── */

export type MiembroEsperanzaPdfRow = {
  full_name: string;
  dni: string | null;
  fecha_nacimiento: string | null;
  telefono: string | null;
  email: string | null;
  activo: boolean;
};

export function buildEsperanzaPdfPresentation(
  miembros: MiembroEsperanzaPdfRow[],
  filterLabel?: string,
): DirectoryPdfPresentation {
  const activos = miembros.filter((m) => m.activo).length;

  return {
    title: "Miembros de Esperanza",
    columns: ["#", "Miembro", "Contacto", "Nacimiento", "Estado"],
    rows: miembros.map((m, i) => {
      const age = calculateAge(m.fecha_nacimiento);
      return [
        String(i + 1),
        identity(m.full_name, m.dni),
        contact(m.telefono, m.email),
        m.fecha_nacimiento
          ? lines(formatDate(m.fecha_nacimiento), age !== null ? `${age} años` : null)
          : "—",
        m.activo ? "Activo" : "Inactivo",
      ];
    }),
    subtitle: `Ordenado alfabéticamente · ${plural(miembros.length, "registro", "registros")}`,
    didParseCell: highlightCells([4], ["Activo"], ["Inactivo"]),
    options: {
      brandedAttendance: {
        summary: [
          plural(miembros.length, "miembro", "miembros"),
          plural(activos, "activo", "activos"),
          plural(miembros.length - activos, "inactivo", "inactivos"),
        ].join(" · "),
        context: filterLabel,
      },
      columnStyles: {
        0: INDEX_COLUMN_STYLE,
        1: { cellWidth: 80 },
        2: { cellWidth: 80 },
        4: { cellWidth: 30 },
      },
      orientation: "landscape",
    },
  };
}
