-- Catequista: puede crear, editar y eliminar grupos (ALL en public.grupos).
--
-- Al eliminar un grupo, confirmandos y charlas asociados quedan con
-- group_id = NULL (ON DELETE SET NULL); no se borran.
-- La gestión de usuarios/roles sigue siendo solo de admin.

DROP POLICY IF EXISTS "Catequista manages grupos" ON public.grupos;

CREATE POLICY "Catequista manages grupos" ON public.grupos FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'catequista'))
  WITH CHECK (public.has_role(auth.uid(), 'catequista'));
