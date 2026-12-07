import { describe, expect, it } from "vitest";
import {
  JUSTIFICACION_MAX_LENGTH,
  getAttendanceStatus,
  normalizeJustificacion,
} from "@/lib/attendance-status";

describe("getAttendanceStatus", () => {
  it("treats a missing record as absent", () => {
    expect(getAttendanceStatus(undefined)).toBe("ausente");
    expect(getAttendanceStatus(null)).toBe("ausente");
  });

  it("returns presente regardless of justification", () => {
    expect(getAttendanceStatus({ presente: true, justificacion: null })).toBe("presente");
  });

  it("returns justificado only when the absence has a non-blank reason", () => {
    expect(getAttendanceStatus({ presente: false, justificacion: "Fiebre" })).toBe("justificado");
    expect(getAttendanceStatus({ presente: false, justificacion: "   " })).toBe("ausente");
    expect(getAttendanceStatus({ presente: false, justificacion: null })).toBe("ausente");
    expect(getAttendanceStatus({ presente: false })).toBe("ausente");
  });
});

describe("normalizeJustificacion", () => {
  it("trims and turns blank input into null", () => {
    expect(normalizeJustificacion("  Viaje familiar  ")).toBe("Viaje familiar");
    expect(normalizeJustificacion("   ")).toBeNull();
  });

  it("caps the text at the max length", () => {
    expect(normalizeJustificacion("a".repeat(JUSTIFICACION_MAX_LENGTH + 20))).toHaveLength(
      JUSTIFICACION_MAX_LENGTH,
    );
  });
});
