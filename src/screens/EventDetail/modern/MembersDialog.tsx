/** Quiénes ingresaron al evento con un código compartido y quiénes todavía no. Solo lo ve el creador. */
import React, { useEffect, useState } from 'react';
import { supabase } from '../../../services/supabase';
import { useLanguage } from '../../../context/LanguageContext';
import { PopupDialog, PopupBlock, PopupRow, PopupText } from '../../../components/modern/PopupDialog';
import { EventMember, memberStatuses } from '../../../utils/eventMembers';

export const membersStrings = {
  es: { title: 'Quiénes ingresaron', hint: 'Cuentas que entraron con un código', joined: 'Ingresó', editor: 'puede editar', viewer: 'solo ver', pending: 'Todavía no', extra: 'no figura como participante', loading: 'Consultando…', empty: 'No hay participantes para mostrar.', error: 'No se pudo consultar. Revisá la conexión e intentá de nuevo.', match: 'Se reconocen por el email o el teléfono cargado en el participante.' },
  en: { title: 'Who has joined', hint: 'Accounts that used a code', joined: 'Joined', editor: 'can edit', viewer: 'view only', pending: 'Not yet', extra: 'not listed as participant', loading: 'Checking…', empty: 'No participants to show.', error: 'Could not check. Verify your connection and try again.', match: 'They are recognized by the email or phone saved on the participant.' },
  pt: { title: 'Quem entrou', hint: 'Contas que usaram um código', joined: 'Entrou', editor: 'pode editar', viewer: 'só ver', pending: 'Ainda não', extra: 'não consta como participante', loading: 'Consultando…', empty: 'Não há participantes para mostrar.', error: 'Não foi possível consultar. Verifique a conexão e tente novamente.', match: 'São reconhecidos pelo email ou telefone salvo no participante.' },
};

interface Props {
  visible: boolean;
  eventId: string;
  /** Sin el creador */
  participants: { id: string; name: string; email?: string; phone?: string; userId?: string }[];
  onClose: () => void;
}

export const MembersDialog: React.FC<Props> = ({ visible, eventId, participants, onClose }) => {
  const { language } = useLanguage();
  const s = membersStrings[language] ?? membersStrings.es;
  const [members, setMembers] = useState<EventMember[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setMembers(null);
    setFailed(false);
    const load = async () => {
      const { data, error } = await supabase.rpc('get_event_members', { event_uuid: eventId });
      if (cancelled) return;
      if (error) {
        console.warn('⚠️ get_event_members:', error.message);
        setFailed(true);
        return;
      }
      setMembers((data ?? []).map((row: any) => ({ userId: row.user_id, name: row.name, email: row.email, phone: row.phone, role: row.role })));
    };
    load().catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [visible, eventId]);

  const rows = members ? memberStatuses(participants, members) : [];

  return (
    <PopupDialog visible={visible} title={s.title} icon="account-check-outline" onClose={onClose}>
      {failed ? <PopupText muted>{s.error}</PopupText> : !members ? <PopupText muted>{s.loading}</PopupText> : rows.length === 0 ? <PopupText muted>{s.empty}</PopupText> : (
        <>
          <PopupBlock>
            {rows.map(row => (
              <PopupRow
                key={row.key}
                icon={row.role ? 'check-circle' : 'clock-outline'}
                label={row.extra ? `${row.name} (${s.extra})` : row.name}
                value={row.role ? `${s.joined} · ${s[row.role]}` : s.pending}
              />
            ))}
          </PopupBlock>
          <PopupText muted>{s.match}</PopupText>
        </>
      )}
    </PopupDialog>
  );
};
