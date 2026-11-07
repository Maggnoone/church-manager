import { formatCurrency } from "./format";
import {
  INDEX_COLUMN_STYLE,
  RED,
  TEAL_DARK,
  type CellData,
  type DirectoryPdfPresentation,
} from "./directory-pdf";

/**
 * Branded "Estado de Pagos" PDF (Boleta, Retiro and Retiro de Esperanza),
 * following the same layout rules as the directory and attendance reports.
 */

export type PagoBalancePdfRow = {
  full_name: string;
  abonado: number;
  pendiente: number;
  pct: number;
};

export type PagoEstado = "Pagado" | "Parcial" | "Sin pagos" | "—";

export function pagoEstado(
  row: Pick<PagoBalancePdfRow, "abonado" | "pendiente">,
  costoPorPersona: number,
): PagoEstado {
  // Without a configured cost nobody "owes" anything, so the status is meaningless.
  if (costoPorPersona <= 0) return "—";
  if (row.pendiente <= 0) return "Pagado";
  return row.abonado > 0 ? "Parcial" : "Sin pagos";
}

const MONEY_COLUMNS = [2, 3, 4];
const PENDIENTE_COLUMN = 4;
const CUMPLIMIENTO_COLUMN = 5;
const ESTADO_COLUMN = 6;

function plural(n: number, singular: string, pluralForm: string) {
  return `${n} ${n === 1 ? singular : pluralForm}`;
}

export function buildPagosPdfPresentation({
  title,
  personLabel,
  balances,
  costoPorPersona,
  totalRecaudado,
  metaTotal,
  pendienteTotal,
  context,
}: {
  title: string;
  /** "Confirmando" or "Miembro". */
  personLabel: string;
  balances: PagoBalancePdfRow[];
  costoPorPersona: number;
  totalRecaudado: number;
  metaTotal: number;
  pendienteTotal: number;
  context?: string;
}): DirectoryPdfPresentation {
  const estados = balances.map((b) => pagoEstado(b, costoPorPersona));
  const count = (estado: PagoEstado) => estados.filter((e) => e === estado).length;

  const didParseCell = (data: CellData) => {
    const { index } = data.column;
    if ([...MONEY_COLUMNS, CUMPLIMIENTO_COLUMN].includes(index)) data.cell.styles.halign = "right";
    if (data.section && data.section !== "body") return;
    const text = data.cell.text.join(" ").trim();

    const row = data.row ? balances[data.row.index] : undefined;
    if (index === PENDIENTE_COLUMN && row && row.pendiente > 0) {
      data.cell.styles.fontStyle = "bold";
      data.cell.styles.textColor = RED;
    }
    if (index === ESTADO_COLUMN) {
      if (text === "Pagado") {
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.textColor = TEAL_DARK;
      } else if (text === "Sin pagos") {
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.textColor = RED;
      }
    }
  };

  return {
    title,
    columns: ["#", personLabel, "Total", "Abonado", "Pendiente", "Cumplimiento", "Estado"],
    rows: balances.map((b, i) => [
      String(i + 1),
      b.full_name,
      formatCurrency(costoPorPersona),
      formatCurrency(b.abonado),
      formatCurrency(b.pendiente),
      `${Math.round(b.pct)}%`,
      estados[i],
    ]),
    subtitle: `Costo por persona: ${formatCurrency(costoPorPersona)} · ${plural(balances.length, "registro", "registros")}`,
    didParseCell,
    options: {
      brandedAttendance: {
        summary: [
          `Recaudado ${formatCurrency(totalRecaudado)} de ${formatCurrency(metaTotal)}`,
          `Pendiente ${formatCurrency(pendienteTotal)}`,
          `${count("Pagado")} al día`,
          `${count("Parcial")} con pago parcial`,
          `${count("Sin pagos")} sin pagos`,
        ].join(" · "),
        context:
          costoPorPersona > 0
            ? context
            : [context, "Costo no configurado"].filter(Boolean).join(" · "),
      },
      columnStyles: {
        0: INDEX_COLUMN_STYLE,
        2: { cellWidth: 26 },
        3: { cellWidth: 26 },
        4: { cellWidth: 26 },
        5: { cellWidth: 26 },
        6: { cellWidth: 22 },
      },
    },
  };
}
