-- Ausencia justificada en el pase de lista de confirmandos.
--
-- Una fila de public.asistencia con presente = false y justificacion no nula
-- es una ausencia justificada. La justificación solo tiene sentido si el
-- confirmando está ausente, por eso el CHECK impide guardarla con
-- presente = true.
--
-- El RLS de public.asistencia no cambia: quien ya puede gestionar la
-- asistencia (admin, catequista, secretaria) puede justificar.

ALTER TABLE public.asistencia
  ADD COLUMN IF NOT EXISTS justificacion TEXT;

ALTER TABLE public.asistencia
  DROP CONSTRAINT IF EXISTS asistencia_justificacion_solo_ausente;

ALTER TABLE public.asistencia
  ADD CONSTRAINT asistencia_justificacion_solo_ausente
  CHECK (
    justificacion IS NULL
    OR (presente = false AND char_length(btrim(justificacion)) BETWEEN 1 AND 500)
  );
