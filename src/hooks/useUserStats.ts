/** Carga los datos de estadísticas y gráficos del usuario (se usa en Perfil y en el Inicio). */
import { useEffect, useState } from 'react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { displayName } from '../utils/displayName';
import { suggestCategory } from '../utils/suggestCategory';
import { countJoinedPeople } from '../services/joinedPeople';
import {
  buildUserStats, buildDataStats, categoryTotals, topFriends,
  type UserStats, type TopFriend, type DataStats, type CategoryTotal,
} from '../utils/userStats';

export interface UserStatsData {
  stats: UserStats | null;
  top: TopFriend[];
  categories: CategoryTotal[];
  data: DataStats | null;
}

/** `enabled`: solo calcula cuando hace falta. `withJoined`: también consulta a la nube quiénes ingresaron con un código. */
export function useUserStats(enabled: boolean, withJoined = false): UserStatsData {
  const { events, expenses, getEventParticipants } = useData();
  const { user } = useAuth();
  const [state, setState] = useState<UserStatsData>({ stats: null, top: [], categories: [], data: null });

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      const counts: Record<string, number> = {};
      const members: Record<string, { id: string; name: string; userId?: string }[]> = {};
      for (const e of events) {
        try {
          const list = await getEventParticipants(e.id);
          counts[e.id] = list.length;
          members[e.id] = list.map(p => ({ id: p.parentParticipantId || p.id, name: displayName(p), userId: p.userId }));
        } catch { counts[e.id] = 0; }
      }
      if (cancelled) return;
      const stats = buildUserStats(events, expenses, counts);
      const top = topFriends(members, [user?.id, user?.supabaseUserId]).slice(0, 10);
      const main = stats.byCurrency[0];
      setState({
        stats,
        top,
        categories: main ? categoryTotals(events, expenses, main.currency, 6, suggestCategory) : [],
        data: buildDataStats(events, expenses, counts, null),
      });
      if (withJoined) {
        const joined = await countJoinedPeople(events.filter(e => !e.isShared).map(e => e.id));
        if (!cancelled) setState(prev => (prev.data ? { ...prev, data: { ...prev.data, people: joined } } : prev));
      }
    })();
    return () => { cancelled = true; };
  }, [enabled, withJoined, events, expenses, getEventParticipants, user?.id, user?.supabaseUserId]);

  return state;
}
