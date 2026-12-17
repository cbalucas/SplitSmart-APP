import { groupShareCodes, ShareCode } from '../src/utils/shareCodes';

const row = (shortCode: string, eventId: string, role: ShareCode['role']): ShareCode => ({
  shareId: `id-${shortCode}`, shortCode, role, eventId, expiresAt: null,
});

describe('groupShareCodes', () => {
  it('deja el código más nuevo de cada permiso por evento', () => {
    const codes = groupShareCodes([
      row('NUEVO', 'a', 'viewer'), row('VIEJO', 'a', 'viewer'), row('EDIT', 'a', 'editor'), row('OTRO', 'b', 'viewer'),
    ]);
    expect(codes.a.viewer?.shortCode).toBe('NUEVO');
    expect(codes.a.editor?.shortCode).toBe('EDIT');
    expect(codes.b.editor).toBeUndefined();
  });

  it('ignora filas sin código o sin evento', () => {
    expect(groupShareCodes([row('', 'a', 'viewer'), row('X', '', 'viewer')])).toEqual({});
  });
});
