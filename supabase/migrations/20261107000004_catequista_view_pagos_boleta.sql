-- Catequista: puede VER los pagos de la boleta (solo lectura).
-- Registrar/editar/borrar pagos de boleta y configurar el costo no están permitidos.

DROP POLICY IF EXISTS "Catequista view pagos boleta" ON public.pagos;
DROP POLICY IF EXISTS "Catequista view costo boleta" ON public.costo_retiro;

CREATE POLICY "Catequista view pagos boleta" ON public.pagos FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'catequista') AND concepto = 'boleta');

CREATE POLICY "Catequista view costo boleta" ON public.costo_retiro FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'catequista') AND concepto = 'boleta');
