-- Auditoría de cambios en pagos (boleta, retiro y retiro de Esperanza).
--
-- Admin y tesorero ya pueden editar y eliminar pagos (políticas "manage"
-- existentes). Este trigger guarda en public.audit_log quién cambió o borró
-- un pago, cuándo, y los valores antes y después, para no perder el rastro
-- del dinero cuando se corrige o elimina un registro.
--
-- SECURITY DEFINER porque audit_log no tiene política de INSERT para
-- usuarios: solo el trigger escribe ahí. Solo admin puede leerlo.

CREATE OR REPLACE FUNCTION public.audit_pagos_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.audit_log (user_id, table_name, action, record_id, details)
  VALUES (
    auth.uid(),
    TG_TABLE_NAME,
    TG_OP,
    OLD.id,
    CASE
      WHEN TG_OP = 'UPDATE' THEN jsonb_build_object('antes', to_jsonb(OLD), 'despues', to_jsonb(NEW))
      ELSE jsonb_build_object('antes', to_jsonb(OLD))
    END
  );
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS pagos_audit ON public.pagos;
CREATE TRIGGER pagos_audit
  AFTER UPDATE OR DELETE ON public.pagos
  FOR EACH ROW EXECUTE FUNCTION public.audit_pagos_change();

DROP TRIGGER IF EXISTS pagos_esperanza_audit ON public.pagos_esperanza;
CREATE TRIGGER pagos_esperanza_audit
  AFTER UPDATE OR DELETE ON public.pagos_esperanza
  FOR EACH ROW EXECUTE FUNCTION public.audit_pagos_change();
