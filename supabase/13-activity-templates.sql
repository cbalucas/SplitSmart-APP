-- ============================================================================
-- Migración: plantillas de actividades compartidas entre app y web
-- Cada usuario ve y modifica únicamente las suyas.
-- Idempotente y segura de re-ejecutar. Requiere 01-schema.sql y 07-lww-sync.sql.
-- Ejecutar en el SQL Editor de Supabase (DEV y PRODUCCIÓN).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.activity_templates (
  id         UUID PRIMARY KEY,
  user_id    UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  tasks      JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_templates_user_id ON public.activity_templates(user_id);

-- Gana la edición más reciente (misma regla que el resto de las tablas)
DROP TRIGGER IF EXISTS trg_activity_templates_updated_at ON public.activity_templates;
CREATE TRIGGER trg_activity_templates_updated_at
  BEFORE INSERT OR UPDATE ON public.activity_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.activity_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "activity_templates_own" ON public.activity_templates;
CREATE POLICY "activity_templates_own"
  ON public.activity_templates FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.activity_templates TO authenticated;

NOTIFY pgrst, 'reload schema';
