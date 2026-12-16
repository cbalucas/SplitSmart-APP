/**
 * Si el campo alias/CBU tiene un link de pago, lo devuelve listo para que WhatsApp lo haga tocable.
 * Un alias o un CBU comunes devuelven null (tienen puntos pero no "/").
 */
export const paymentLink = (value?: string | null): string | null => {
  const text = value?.trim() ?? '';
  const match = /^(?:https?:\/\/)?((?:[\w-]+\.)+[a-z]{2,}\/\S*)$/i.exec(text);
  return match ? `https://${match[1]}` : null;
};
