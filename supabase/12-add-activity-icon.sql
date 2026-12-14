-- ============================================================================
-- Migración: agregar columna "icon" a public.activities
-- Ícono elegido a mano para una actividad (NULL = automático según el título).
-- Idempotente y segura de re-ejecutar.
-- Ejecutar en el SQL Editor de Supabase (DEV y PRODUCCIÓN).
-- ============================================================================

ALTER TABLE public.activities ADD COLUMN IF NOT EXISTS icon TEXT;

-- Que la API vea la columna enseguida
NOTIFY pgrst, 'reload schema';
