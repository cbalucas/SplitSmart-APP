/** Cruza las cuentas que ingresaron a un evento compartido con sus participantes. */
import { samePhone } from './phone';

export interface EventMember {
  userId: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  role: 'editor' | 'viewer';
}

interface MemberParticipant {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  userId?: string | null;
}

export interface MemberStatus {
  key: string;
  name: string;
  /** null = todavía no ingresó */
  role: 'editor' | 'viewer' | null;
  /** Ingresó, pero no coincide con ningún participante */
  extra?: boolean;
}

const sameEmail = (a?: string | null, b?: string | null) =>
  !!a?.trim() && a.trim().toLowerCase() === b?.trim().toLowerCase();

// El nombre no se compara: dos personas distintas pueden llamarse igual
const matches = (participant: MemberParticipant, member: EventMember) =>
  participant.userId === member.userId
  || sameEmail(participant.email, member.email)
  || samePhone(participant.phone, member.phone);

export function memberStatuses(participants: MemberParticipant[], members: EventMember[]): MemberStatus[] {
  const pending = [...members];
  const rows: MemberStatus[] = participants.map(participant => {
    const index = pending.findIndex(member => matches(participant, member));
    const found = index >= 0 ? pending.splice(index, 1)[0] : null;
    return { key: participant.id, name: participant.name, role: found?.role ?? null };
  });
  return [
    ...rows.filter(row => row.role),
    ...pending.map(member => ({ key: member.userId, name: member.name, role: member.role, extra: true })),
    ...rows.filter(row => !row.role),
  ];
}
