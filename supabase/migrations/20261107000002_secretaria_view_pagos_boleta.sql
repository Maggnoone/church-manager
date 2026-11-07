-- Secretaria: puede VER los pagos de la boleta (solo lectura).
--
-- Alcance:
--   - public.pagos: SELECT WHERE concepto = 'boleta'
--     (se suma a "Secretaria view pagos retiro").
--   - public.costo_retiro: SELECT WHERE concepto = 'boleta'
--     (necesario para calcular saldos pendientes).
--   - INSERT/UPDATE/DELETE de boleta siguen siendo admin/tesorero.

DROP POLICY IF EXISTS "Secretaria view pagos boleta" ON public.pagos;
DROP POLICY IF EXISTS "Secretaria view costo boleta" ON public.costo_retiro;

CREATE POLICY "Secretaria view pagos boleta" ON public.pagos FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'secretaria') AND concepto = 'boleta');

CREATE POLICY "Secretaria view costo boleta" ON public.costo_retiro FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'secretaria') AND concepto = 'boleta');
