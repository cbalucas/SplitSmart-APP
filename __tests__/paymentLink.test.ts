import { paymentLink } from '../src/utils/paymentLink';

describe('paymentLink', () => {
  it('reconoce un link de pago, con o sin https', () => {
    expect(paymentLink('https://link.mercadopago.com.ar/ana')).toBe('https://link.mercadopago.com.ar/ana');
    expect(paymentLink(' Https://mpago.la/2AbC ')).toBe('https://mpago.la/2AbC');
    expect(paymentLink('mpago.la/2AbC')).toBe('https://mpago.la/2AbC');
  });

  it('deja como están los alias y CBU', () => {
    expect(paymentLink('ana.perez.mp')).toBeNull();
    expect(paymentLink('0000003100010000000001')).toBeNull();
    expect(paymentLink('mi link es mpago.la/2AbC')).toBeNull();
    expect(paymentLink(undefined)).toBeNull();
  });
});
