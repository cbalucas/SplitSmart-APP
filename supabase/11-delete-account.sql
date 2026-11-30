-- =====================================================================
-- SplitSmart — Eliminación de cuenta (requisito de Google Play)
-- =====================================================================
-- Ejecutar DESPUÉS de 01..09. Idempotente.
-- Lo invoca SOLO la Edge Function "delete-account" (service_role) con el uid
-- ya verificado desde el JWT. Un usuario nunca puede borrar a otro.
--
-- Qué hace:
--   1) Borra los eventos creados por el usuario (cascada: gastos, pagadores,
--      splits, liquidaciones, consolidación, actividades, colaboradores).
--   2) Borra sus QR/códigos compartidos y su membresía como colaborador.
--   3) Borra los participantes que creó y que ya no están en ningún evento.
--   4) Anonimiza los participantes que quedan en eventos de OTRAS personas
--      (quita user_id, email, teléfono, alias/CBU y avatar).
--   5) Borra su perfil (cascada: preferencias, tokens, notificaciones, invitaciones).
-- La Edge Function elimina después las fotos del bucket 'receipts' y el
-- usuario de auth.users.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.delete_user_data(p_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'p_user_id requerido';
  END IF;

  -- 1) Eventos propios (la cascada limpia todo lo que cuelga del evento)
  DELETE FROM public.events WHERE creator_id = p_user_id;

  -- 2) Compartidos y colaboración
  DELETE FROM public.shared_events       WHERE owner_id = p_user_id;
  DELETE FROM public.event_collaborators WHERE user_id  = p_user_id;

  -- 3) Participantes creados por el usuario que ya no se usan en ningún evento
  DELETE FROM public.participants p
   WHERE p.created_by_user_id = p_user_id
     AND NOT EXISTS (SELECT 1 FROM public.event_participants ep WHERE ep.participant_id = p.id)
     AND NOT EXISTS (SELECT 1 FROM public.expenses        e  WHERE e.payer_id        = p.id)
     AND NOT EXISTS (SELECT 1 FROM public.expense_payers   x  WHERE x.participant_id  = p.id)
     AND NOT EXISTS (SELECT 1 FROM public.splits           s  WHERE s.participant_id  = p.id)
     AND NOT EXISTS (SELECT 1 FROM public.settlements      st WHERE st.from_participant_id = p.id OR st.to_participant_id = p.id)
     AND NOT EXISTS (SELECT 1 FROM public.consolidation_assignments c WHERE c.payer_id = p.id OR c.debtor_id = p.id);

  -- 4) Datos personales del usuario en eventos de otras personas
  UPDATE public.participants
     SET user_id = NULL, email = NULL, phone = NULL, alias_cbu = NULL, avatar = NULL
   WHERE user_id = p_user_id;
  UPDATE public.participants
     SET created_by_user_id = NULL
   WHERE created_by_user_id = p_user_id;

  -- 5) Perfil (cascada: user_preferences, push_tokens, notifications, event_invitations)
  DELETE FROM public.users WHERE id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_user_data(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_user_data(UUID) TO service_role;
