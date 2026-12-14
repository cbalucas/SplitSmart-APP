import { Participant } from '../types';

/**
 * Una cuenta local enlazada con la nube tiene dos ids: el local (user.id) y el de
 * Supabase, que es el que traen las filas descargadas. Traduce el segundo al primero
 * para que el resto de la app siga comparando contra user.id.
 */
export const asLocalOwner = (participant: Participant, localId: string, cloudId: string): Participant => ({
  ...participant,
  createdByUserId: participant.createdByUserId === cloudId ? localId : participant.createdByUserId,
  userId: participant.userId === cloudId ? localId : participant.userId,
});
