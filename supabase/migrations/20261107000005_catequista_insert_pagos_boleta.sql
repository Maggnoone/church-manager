-- Catequista: puede REGISTRAR (INSERT) pagos de la boleta.
-- UPDATE/DELETE de pagos y la configuración del costo siguen siendo admin/tesorero.

DROP POLICY IF EXISTS "Catequista insert pagos boleta" ON public.pagos;

CREATE POLICY "Catequista insert pagos boleta" ON public.pagos FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'catequista') AND concepto = 'boleta');
