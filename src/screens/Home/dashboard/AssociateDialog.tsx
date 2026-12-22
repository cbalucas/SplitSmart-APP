/** Elegir qué amigo soy yo, para vincularlo a mi perfil (o crear uno con mis datos). */
import React, { useEffect, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useData } from '../../../context/DataContext';
import { useLanguage } from '../../../context/LanguageContext';
import { databaseService } from '../../../services/DatabaseFactory';
import { showAlert } from '../../../services/alertService';
import { selfParticipantId } from '../../../utils/selfParticipant';
import { PopupDialog, PopupBlock, PopupRow, PopupText } from '../../../components/modern/PopupDialog';
import { Participant } from '../../../types';
import { dashboardStrings } from './strings';
import { byName } from '../../../utils/sortByName';
import { displayName, matchesPerson } from '../../../utils/displayName';

/** Opción "ninguno de la lista" */
const NEW = 'new';

interface Props {
  visible: boolean;
  onClose: () => void;
  onLinked: () => void;
}

export const AssociateDialog: React.FC<Props> = ({ visible, onClose, onLinked }) => {
  const { user } = useAuth();
  const { getUserProfile } = useData();
  const { language } = useLanguage();
  const s = dashboardStrings[language] ?? dashboardStrings.es;
  const [friends, setFriends] = useState<Participant[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible || !user) return;
    setChosen(null);
    const mine = [user.id, user.supabaseUserId];
    databaseService.getParticipants()
      .then(all => setFriends(all
        .filter(p => p.participantType === 'friend' && !p.userId && (!p.createdByUserId || mine.includes(p.createdByUserId)))
        .sort(byName)))
      .catch(() => setFriends([]));
  }, [visible, user]);

  const save = async () => {
    if (!user || !chosen) return;
    setSaving(true);
    try {
      if (chosen === NEW) {
        const profile: any = await getUserProfile(user.id).catch(() => null);
        const now = new Date().toISOString();
        await databaseService.createParticipant({
          id: selfParticipantId(user.supabaseUserId || user.id),
          name: profile?.name || user.name || user.username,
          email: profile?.email || user.email || undefined,
          phone: profile?.phone || undefined,
          alias_cbu: profile?.alias_cbu || undefined,
          isActive: true,
          participantType: 'friend',
          userId: user.id,
          createdByUserId: user.id,
          isPublic: false,
          createdAt: now,
          updatedAt: now,
        });
      } else {
        await databaseService.updateParticipant(chosen, { userId: user.id, createdByUserId: user.id });
      }
      onClose();
      onLinked();
    } catch (error) {
      console.error('Error associating participant:', error);
      showAlert({ type: 'error', title: 'Error', message: s.associateError });
    } finally {
      setSaving(false);
    }
  };

  const row = (id: string, label: string) => (
    <PopupRow key={id} icon={chosen === id ? 'radiobox-marked' : 'radiobox-blank'} label={label} onPress={() => setChosen(id)} />
  );

  return (
    <PopupDialog
      visible={visible}
      title={s.associateTitle}
      icon="account-switch-outline"
      onClose={onClose}
      closeLabel={s.cancel}
      confirm={{ label: s.associate, onPress: save, disabled: !chosen || saving }}
    >
      <PopupText muted>{s.associateHint}</PopupText>
      <PopupBlock>
        {friends.map(friend => row(friend.id, displayName(friend)))}
        {row(NEW, s.associateNew)}
      </PopupBlock>
    </PopupDialog>
  );
};
