jest.mock('../src/services/supabase', () => ({ supabase: {} }));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));

import { ReceiptStorageService, receiptRef, isLocalUri } from '../src/services/ReceiptStorageService';

describe('ReceiptStorageService.mergeOnPull', () => {
  it('con referencia de nube gana la remota (así se ven los reemplazos de otros equipos)', () => {
    expect(ReceiptStorageService.mergeOnPull('file:///a.jpg', 'storage:ev/expense-1.jpg')).toBe('storage:ev/expense-1.jpg');
    expect(ReceiptStorageService.mergeOnPull(null, 'storage:ev/expense-1.jpg')).toBe('storage:ev/expense-1.jpg');
  });
  it('nunca pisa el comprobante local con null ni con una ruta ajena', () => {
    expect(ReceiptStorageService.mergeOnPull('file:///a.jpg', null)).toBe('file:///a.jpg');
    expect(ReceiptStorageService.mergeOnPull('file:///a.jpg', 'file:///otro-celular.jpg')).toBe('file:///a.jpg');
  });
  it('una URL http(s) remota gana', () => {
    expect(ReceiptStorageService.mergeOnPull('file:///a.jpg', 'https://x/y.jpg')).toBe('https://x/y.jpg');
  });
});

describe('ReceiptStorageService.cloudRefFor / prepareForCloud', () => {
  it('arma la referencia determinística para un archivo local', () => {
    expect(ReceiptStorageService.cloudRefFor('expense', { id: 'x1', event_id: 'ev', receipt_image: 'file:///a.jpg' }))
      .toBe(receiptRef('ev', 'expense', 'x1'));
  });
  it('sin comprobante no hay referencia', () => {
    expect(ReceiptStorageService.cloudRefFor('settlement', { id: 's', event_id: 'ev', receipt_image: null })).toBeUndefined();
  });
  it('una referencia de nube se manda tal cual sin subir nada', async () => {
    const r = await ReceiptStorageService.prepareForCloud('expense', { id: 'x1', event_id: 'ev', receipt_image: 'storage:ev/expense-x1.jpg' });
    expect(r).toEqual({ value: 'storage:ev/expense-x1.jpg', failed: false });
  });
  it('reconoce URIs locales', () => {
    expect(isLocalUri('file:///a.jpg')).toBe(true);
    expect(isLocalUri('storage:a')).toBe(false);
  });
});
