export interface ShareCode {
  shareId: string;
  shortCode: string;
  role: 'editor' | 'viewer';
  eventId: string;
  expiresAt: string | null;
}

/** Un código por permiso: el de ver y el de editar. */
export type EventShareCodes = Partial<Record<ShareCode['role'], ShareCode>>;

/** Agrupa por evento. Las filas vienen de la más nueva a la más vieja: queda la primera de cada permiso. */
export function groupShareCodes(rows: ShareCode[]): Record<string, EventShareCodes> {
  const byEvent: Record<string, EventShareCodes> = {};
  for (const row of rows) {
    if (!row.eventId || !row.shortCode) continue;
    const codes = (byEvent[row.eventId] ??= {});
    codes[row.role] ??= row;
  }
  return byEvent;
}
