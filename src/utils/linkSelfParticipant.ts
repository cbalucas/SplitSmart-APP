/**
 * Busca el "amigo propio" del usuario y, si existe pero quedó sin vincular (por ejemplo,
 * tras importar datos de otro dispositivo), lo vincula. Se reconoce por el id determinista
 * o por el email. Devuelve null solo si no hay ninguno y hace falta crearlo.
 */
import { Participant } from '../types';
import { selfParticipantId } from './selfParticipant';

interface ParticipantStore {
  getParticipantByUserId(userId: string): Promise<Participant | null>;
  getParticipants(): Promise<Participant[]>;
  updateParticipant(id: string, updates: Partial<Participant>): Promise<void>;
}

const sameEmail = (a?: string | null, b?: string | null) =>
  !!a?.trim() && a.trim().toLowerCase() === b?.trim().toLowerCase();

export async function linkSelfParticipant(
  db: ParticipantStore,
  user: { id: string; email?: string | null; supabaseUserId?: string | null },
): Promise<Participant | null> {
  const linked = await db.getParticipantByUserId(user.id);
  if (linked) return linked;

  const all = await db.getParticipants();
  const selfIds = [user.id, user.supabaseUserId]
    .filter((id): id is string => !!id)
    .map(selfParticipantId);
  const byEmail = all.filter(p => sameEmail(p.email, user.email));
  const found =
    all.find(p => selfIds.includes(p.id)) ||
    byEmail.find(p => p.participantType === 'friend') ||
    byEmail[0];
  if (!found) return null;

  const changes: Partial<Participant> = {
    userId: user.id,
    createdByUserId: user.id,
    participantType: 'friend',
  };
  await db.updateParticipant(found.id, changes);
  return { ...found, ...changes };
}
