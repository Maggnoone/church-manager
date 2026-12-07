export type AttendanceStatus = "presente" | "ausente" | "justificado";

export const JUSTIFICACION_MAX_LENGTH = 500;

export const attendanceStatusLabel: Record<AttendanceStatus, string> = {
  presente: "Presente",
  ausente: "Ausente",
  justificado: "Justificado",
};

type AttendanceLike = { presente: boolean; justificacion?: string | null } | null | undefined;

/** Sin registro cuenta como ausente; ausente con motivo cuenta como justificado. */
export function getAttendanceStatus(record: AttendanceLike): AttendanceStatus {
  if (record?.presente) return "presente";
  return record?.justificacion?.trim() ? "justificado" : "ausente";
}

export function normalizeJustificacion(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, JUSTIFICACION_MAX_LENGTH) : null;
}
