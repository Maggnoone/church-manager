-- Secretaria: puede EDITAR (UPDATE) todos los datos de confirmandos y padrinos.
--
-- Alcance:
--   - public.confirmandos: UPDATE (todos los campos, incluidos estado y grupo).
--   - public.padrinos: UPDATE.
--   - INSERT y DELETE siguen sin estar permitidos para secretaria
--     (crear: admin/catequista; eliminar confirmandos: solo admin).

DROP POLICY IF EXISTS "Secretaria update confirmandos" ON public.confirmandos;
DROP POLICY IF EXISTS "Secretaria update padrinos" ON public.padrinos;

CREATE POLICY "Secretaria update confirmandos" ON public.confirmandos FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'secretaria'))
  WITH CHECK (public.has_role(auth.uid(), 'secretaria'));

CREATE POLICY "Secretaria update padrinos" ON public.padrinos FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'secretaria'))
  WITH CHECK (public.has_role(auth.uid(), 'secretaria'));
