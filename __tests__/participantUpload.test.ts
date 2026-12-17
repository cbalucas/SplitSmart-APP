/** Un vínculo a una cuenta inexistente no debe frenar la subida de los demás participantes. */

jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));

const mockUploaded: any[] = [];
let mockOtherError = '';

jest.mock('../src/services/supabase', () => ({
  supabase: {
    from: () => ({
      upsert: async (rows: any[]) => {
        if (mockOtherError) return { error: { message: mockOtherError } };
        if (rows.some(r => r.user_id === 'no-existe')) {
          return { error: { message: 'violates foreign key constraint "participants_user_id_fkey"' } };
        }
        mockUploaded.push(...rows);
        return { error: null };
      },
    }),
  },
}));

import { SupabaseSyncService } from '../src/services/SupabaseSyncService';

const service = new SupabaseSyncService({} as any) as any;

beforeEach(() => { mockUploaded.length = 0; mockOtherError = ''; });

it('sube todos, y solo al del vínculo roto se lo quita', async () => {
  const { error } = await service._upsertParticipants([
    { id: '1', user_id: 'existe' }, { id: '2', user_id: 'no-existe' }, { id: '3', user_id: null },
  ]);
  expect(error).toBeNull();
  expect(mockUploaded).toEqual([{ id: '1', user_id: 'existe' }, { id: '2', user_id: null }, { id: '3', user_id: null }]);
});

it('devuelve cualquier otro error sin reintentar', async () => {
  mockOtherError = 'sin conexión';
  const { error } = await service._upsertParticipants([{ id: '1', user_id: 'existe' }]);
  expect(error.message).toBe('sin conexión');
  expect(mockUploaded).toEqual([]);
});
