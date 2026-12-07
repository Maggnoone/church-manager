-- Secretaria: puede AGREGAR (INSERT) confirmandos.
--
-- Alcance:
--   - public.confirmandos: INSERT (UPDATE ya estaba permitido en 20261107000000).
--   - DELETE de confirmandos sigue siendo solo admin.
--   - public.padrinos sin cambios: secretaria puede asignar un padrino
--     existente al confirmando, pero no crear padrinos.

DROP POLICY IF EXISTS "Secretaria insert confirmandos" ON public.confirmandos;

CREATE POLICY "Secretaria insert confirmandos" ON public.confirmandos FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'secretaria'));
