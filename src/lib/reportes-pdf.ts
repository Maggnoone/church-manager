import { formatCurrency, formatDate } from "./format";
import {
  CONFIRMANDO_STATUS_LABEL,
  INDEX_COLUMN_STYLE,
  highlightCells,
  identity,
  lines,
  plural,
  type CellData,
  type ConfirmandoPdfRow,
  type DirectoryPdfPresentation,
} from "./directory-pdf";

/**
 * Branded PDFs for the "Exportar" tab in Reportes. They follow the same rules as
 * the directory listings: `#` column, identity first (name + CI · age), status
 * columns last and highlighted, and a summary box with the totals that matter.
 */

export type ReporteConfirmandoRow = ConfirmandoPdfRow & {
  contacto_padres: string | null;
  fecha_confirmacion: string | null;
};

const statusLabel = (status: string) => CONFIRMANDO_STATUS_LABEL[status] ?? status;

/** Prefers the parents' contact, then the confirmando's own phone and email. */
function familyContact(c: ReporteConfirmandoRow) {
  return (
    lines(c.contacto_padres ? `Padres: ${c.contacto_padres}` : null, c.telefono, c.email) || "—"
  );
}

/* ── Pendientes de aptitud ── */

export function buildPendientesAptitudPdfPresentation(
  confirmandos: ReporteConfirmandoRow[],
): DirectoryPdfPresentation {
  const sinBautismo = confirmandos.filter((c) => !c.has_baptism).length;
  const sinComunion = confirmandos.filter((c) => !c.has_communion).length;
  const sinPadrino = confirmandos.filter((c) => !c.padrinos?.full_name).length;

  return {
    title: "Confirmandos pendientes de aptitud",
    columns: ["#", "Confirmando", "Contacto", "Grupo", "Padrino", "Bautismo", "Comunión"],
    rows: confirmandos.map((c, i) => [
      String(i + 1),
      identity(c.full_name, c.dni, c.fecha_nacimiento),
      familyContact(c),
      c.grupos?.nombre ?? "—",
      c.padrinos?.full_name ?? "Sin asignar",
      c.has_baptism ? "Sí" : "Falta",
      c.has_communion ? "Sí" : "Falta",
    ]),
    subtitle: `Confirmandos en formación activa · ${plural(confirmandos.length, "registro", "registros")}`,
    didParseCell: highlightCells([4, 5, 6], ["Sí"], ["Falta", "Sin asignar"]),
    options: {
      brandedAttendance: {
        summary: [
          plural(confirmandos.length, "pendiente", "pendientes"),
          `${sinBautismo} sin bautismo`,
          `${sinComunion} sin comunión`,
          `${sinPadrino} sin padrino`,
        ].join(" · "),
      },
      columnStyles: {
        0: INDEX_COLUMN_STYLE,
        1: { cellWidth: 62 },
        2: { cellWidth: 62 },
        5: { cellWidth: 24, halign: "center" },
        6: { cellWidth: 24, halign: "center" },
      },
      orientation: "landscape",
    },
  };
}

/* ── Aptos / confirmados ── */

export function buildAptosConfirmadosPdfPresentation(
  confirmandos: ReporteConfirmandoRow[],
): DirectoryPdfPresentation {
  const count = (status: string) => confirmandos.filter((c) => c.status === status).length;

  return {
    title: "Confirmandos aptos y confirmados",
    columns: ["#", "Confirmando", "Grupo", "Padrino", "Fecha de confirmación", "Estado"],
    rows: confirmandos.map((c, i) => [
      String(i + 1),
      identity(c.full_name, c.dni, c.fecha_nacimiento),
      c.grupos?.nombre ?? "—",
      c.padrinos?.full_name ?? "Sin asignar",
      c.fecha_confirmacion ? formatDate(c.fecha_confirmacion) : "—",
      statusLabel(c.status),
    ]),
    subtitle: `Ordenado alfabéticamente · ${plural(confirmandos.length, "registro", "registros")}`,
    didParseCell: highlightCells([5], ["Confirmado"], []),
    options: {
      brandedAttendance: {
        summary: [
          plural(confirmandos.length, "confirmando", "confirmandos"),
          plural(count("apto"), "apto", "aptos"),
          plural(count("confirmado"), "confirmado", "confirmados"),
        ].join(" · "),
      },
      columnStyles: {
        0: INDEX_COLUMN_STYLE,
        1: { cellWidth: 70 },
        4: { cellWidth: 45 },
        5: { cellWidth: 30 },
      },
      orientation: "landscape",
    },
  };
}

/* ── Sin bautismo ── */

export function buildSinBautismoPdfPresentation(
  confirmandos: ReporteConfirmandoRow[],
): DirectoryPdfPresentation {
  const sinContacto = confirmandos.filter(
    (c) => !c.contacto_padres && !c.telefono && !c.email,
  ).length;

  return {
    title: "Confirmandos sin bautismo registrado",
    columns: ["#", "Confirmando", "Contacto", "Grupo", "Estado"],
    rows: confirmandos.map((c, i) => [
      String(i + 1),
      identity(c.full_name, c.dni, c.fecha_nacimiento),
      familyContact(c),
      c.grupos?.nombre ?? "—",
      statusLabel(c.status),
    ]),
    subtitle: `Requieren completar el requisito de bautismo · ${plural(confirmandos.length, "registro", "registros")}`,
    didParseCell: highlightCells([4], [], ["Baja"]),
    options: {
      brandedAttendance: {
        summary: [
          plural(confirmandos.length, "confirmando sin bautismo", "confirmandos sin bautismo"),
          `${sinContacto} sin datos de contacto`,
        ].join(" · "),
      },
      columnStyles: {
        0: INDEX_COLUMN_STYLE,
        1: { cellWidth: 75 },
        2: { cellWidth: 85 },
        4: { cellWidth: 30 },
      },
      orientation: "landscape",
    },
  };
}

/* ── Historial de pagos ── */

export type ReportePagoRow = {
  fecha: string;
  monto: number | string;
  metodo: string;
  referencia: string | null;
  confirmandos?: { full_name: string | null } | null;
};

const METODO_LABEL: Record<string, string> = {
  efectivo: "Efectivo",
  transferencia: "Transferencia",
  tarjeta: "Tarjeta",
};

const MONTO_COLUMN = 5;

export function buildHistorialPagosPdfPresentation(
  pagos: ReportePagoRow[],
  context?: string,
): DirectoryPdfPresentation {
  const total = pagos.reduce((sum, p) => sum + Number(p.monto), 0);
  const byMethod = new Map<string, number>();
  for (const p of pagos) {
    const label = METODO_LABEL[p.metodo] ?? p.metodo;
    byMethod.set(label, (byMethod.get(label) ?? 0) + Number(p.monto));
  }

  return {
    title: "Historial de pagos",
    columns: ["#", "Fecha", "Confirmando", "Método", "Referencia", "Monto"],
    rows: pagos.map((p, i) => [
      String(i + 1),
      formatDate(p.fecha),
      p.confirmandos?.full_name ?? "—",
      METODO_LABEL[p.metodo] ?? p.metodo,
      p.referencia?.trim() || "—",
      formatCurrency(Number(p.monto)),
    ]),
    subtitle: `Del más reciente al más antiguo · ${plural(pagos.length, "pago", "pagos")}`,
    didParseCell: (data: CellData) => {
      if (data.column.index === MONTO_COLUMN) data.cell.styles.halign = "right";
    },
    options: {
      brandedAttendance: {
        summary: [
          `Total ${formatCurrency(total)}`,
          plural(pagos.length, "pago", "pagos"),
          ...[...byMethod].map(([label, amount]) => `${label} ${formatCurrency(amount)}`),
        ].join(" · "),
        context,
      },
      columnStyles: {
        0: INDEX_COLUMN_STYLE,
        1: { cellWidth: 26 },
        3: { cellWidth: 30 },
        5: { cellWidth: 32 },
      },
    },
  };
}
