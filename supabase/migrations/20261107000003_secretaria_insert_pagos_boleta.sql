-- Secretaria: puede REGISTRAR (INSERT) pagos de la boleta.
-- UPDATE/DELETE de pagos y la configuración del costo siguen siendo admin/tesorero.

DROP POLICY IF EXISTS "Secretaria insert pagos boleta" ON public.pagos;

CREATE POLICY "Secretaria insert pagos boleta" ON public.pagos FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'secretaria') AND concepto = 'boleta');
