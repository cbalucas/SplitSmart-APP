import { linkSelfParticipant } from '../src/utils/linkSelfParticipant';
import { selfParticipantId } from '../src/utils/selfParticipant';

const store = (participants: any[], linked: any = null) => ({
  getParticipantByUserId: jest.fn(async () => linked),
  getParticipants: jest.fn(async () => participants),
  updateParticipant: jest.fn(async () => {}),
});
const user = { id: 'u1', email: 'yo@mail.com' };

describe('linkSelfParticipant', () => {
  it('no toca nada si ya está vinculado', async () => {
    const db = store([], { id: 'p1' });
    expect((await linkSelfParticipant(db, user))?.id).toBe('p1');
    expect(db.updateParticipant).not.toHaveBeenCalled();
  });

  it('vincula al amigo con el mismo email, sin distinguir mayúsculas', async () => {
    const db = store([{ id: 'p2', email: ' YO@mail.com', participantType: 'friend' }]);
    expect((await linkSelfParticipant(db, user))?.id).toBe('p2');
    expect(db.updateParticipant).toHaveBeenCalledWith('p2', {
      userId: 'u1', createdByUserId: 'u1', participantType: 'friend',
    });
  });

  it('prefiere el del id propio', async () => {
    const db = store([
      { id: 'p2', email: 'yo@mail.com', participantType: 'friend' },
      { id: selfParticipantId('u1'), email: 'otro@mail.com', participantType: 'friend' },
    ]);
    expect((await linkSelfParticipant(db, user))?.id).toBe(selfParticipantId('u1'));
  });

  it('devuelve null si no hay coincidencia', async () => {
    const db = store([{ id: 'p3', email: '', participantType: 'friend' }]);
    expect(await linkSelfParticipant(db, { id: 'u1' })).toBeNull();
  });
});
