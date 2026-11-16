-- =====================================================================
-- SplitSmart — Comprobantes (fotos) en Supabase Storage
-- =====================================================================
-- Ejecutar DESPUÉS de 01-schema.sql, 02-rls.sql y 08-shared-collaboration.sql.
--
-- Crea el bucket PRIVADO "receipts" y políticas para que solo puedan
-- leer/escribir quienes tienen acceso al evento:
--   - Lectura:   user_can_access_event (creador, participante, colaborador)
--   - Escritura: user_can_edit_event   (creador, participante, colaborador editor)
--
-- Convención de rutas: <event_id>/<expense|settlement>-<id>.jpg
-- (la primera carpeta es el UUID del evento y se usa para autorizar).
--
-- IDEMPOTENTE: se puede ejecutar varias veces.
-- =====================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES ('receipts', 'receipts', false)
ON CONFLICT (id) DO NOTHING;

-- Extrae el UUID del evento desde la ruta del objeto; NULL si no es válido
-- (evita errores de cast y deniega el acceso).
CREATE OR REPLACE FUNCTION public.receipt_event_id(object_name TEXT)
RETURNS UUID AS $$
DECLARE
  first_folder TEXT := split_part(object_name, '/', 1);
BEGIN
  IF first_folder ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN first_folder::uuid;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql IMMUTABLE SET search_path = '';

DROP POLICY IF EXISTS "receipts_select" ON storage.objects;
CREATE POLICY "receipts_select" ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'receipts'
    AND public.receipt_event_id(name) IS NOT NULL
    AND public.user_can_access_event(public.receipt_event_id(name))
  );

DROP POLICY IF EXISTS "receipts_insert" ON storage.objects;
CREATE POLICY "receipts_insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'receipts'
    AND public.receipt_event_id(name) IS NOT NULL
    AND public.user_can_edit_event(public.receipt_event_id(name))
  );

DROP POLICY IF EXISTS "receipts_update" ON storage.objects;
CREATE POLICY "receipts_update" ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'receipts'
    AND public.receipt_event_id(name) IS NOT NULL
    AND public.user_can_edit_event(public.receipt_event_id(name))
  )
  WITH CHECK (
    bucket_id = 'receipts'
    AND public.receipt_event_id(name) IS NOT NULL
    AND public.user_can_edit_event(public.receipt_event_id(name))
  );

DROP POLICY IF EXISTS "receipts_delete" ON storage.objects;
CREATE POLICY "receipts_delete" ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'receipts'
    AND public.receipt_event_id(name) IS NOT NULL
    AND public.user_can_edit_event(public.receipt_event_id(name))
  );

-- =====================================================================
-- FIN — Comprobantes en Storage
-- =====================================================================
