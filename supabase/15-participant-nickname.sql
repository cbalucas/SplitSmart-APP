-- ============================================================================
-- Migración: apodo opcional de los participantes / amigos
-- public.participants.nickname: cómo se la conoce a la persona (NULL = sin apodo).
-- Idempotente y segura de re-ejecutar.
-- Ejecutar en el SQL Editor de Supabase (primero DEV, al publicar también PRODUCCIÓN).
-- ============================================================================

ALTER TABLE public.participants ADD COLUMN IF NOT EXISTS nickname TEXT;

-- Que la API vea la columna enseguida
NOTIFY pgrst, 'reload schema';
