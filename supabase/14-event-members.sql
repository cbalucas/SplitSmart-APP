-- =====================================================================
-- SplitSmart — Quiénes ingresaron a un evento compartido
-- =====================================================================
-- Ejecutar DESPUÉS de 08-shared-collaboration.sql. Primero en DEV, después en PROD.
-- IDEMPOTENTE: se puede ejecutar varias veces.
--
-- public.users solo deja leer la propia fila, así que los nombres se entregan con una
-- función SECURITY DEFINER que responde únicamente al CREADOR del evento.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.get_event_members(event_uuid UUID)
RETURNS TABLE (user_id UUID, name TEXT, email TEXT, phone TEXT, role TEXT, joined_at TIMESTAMPTZ)
AS $$
  SELECT ec.user_id, u.name, u.email, u.phone, ec.role, ec.created_at
  FROM public.event_collaborators ec
  JOIN public.users u ON u.id = ec.user_id
  WHERE ec.event_id = event_uuid
    AND EXISTS (SELECT 1 FROM public.events e WHERE e.id = event_uuid AND e.creator_id = auth.uid())
    AND ec.user_id <> auth.uid()
  ORDER BY ec.created_at;
$$ LANGUAGE sql SECURITY DEFINER STABLE SET search_path = '';

REVOKE EXECUTE ON FUNCTION public.get_event_members(UUID) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.get_event_members(UUID) TO authenticated;
