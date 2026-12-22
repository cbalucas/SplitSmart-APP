/** Gráfico del Inicio elegido por el usuario: se guarda como preferencia y vale para los próximos ingresos. */
import { useCallback, useEffect, useState } from 'react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { DashboardChart, DASHBOARD_CHART_KEY, parseDashboardChart } from '../utils/dashboardChart';

let cache: { userId: string; choice: DashboardChart } | null = null;

export function useDashboardChart() {
  const { user } = useAuth();
  const { getUserPreference, setUserPreference } = useData();
  const userId = user?.id;
  const [choice, setChoice] = useState<DashboardChart>(cache && cache.userId === userId ? cache.choice : 'top');

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    getUserPreference(userId, DASHBOARD_CHART_KEY)
      .then(raw => {
        if (cancelled) return;
        const parsed = parseDashboardChart(raw);
        cache = { userId, choice: parsed };
        setChoice(parsed);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [userId, getUserPreference]);

  const choose = useCallback((next: DashboardChart) => {
    setChoice(next);
    if (!userId) return;
    cache = { userId, choice: next };
    setUserPreference(userId, DASHBOARD_CHART_KEY, next).catch(() => {});
  }, [userId, setUserPreference]);

  return { choice, choose };
}
