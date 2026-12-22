/** Gráfico que se muestra en el Inicio: el top 10 (por defecto) o el reparto por categoría. Solo lógica pura. */

export const DASHBOARD_CHARTS = ['top', 'categories'] as const;
export type DashboardChart = (typeof DASHBOARD_CHARTS)[number];
export const DASHBOARD_CHART_KEY = 'dashboardChart';

export function parseDashboardChart(raw: string | null | undefined): DashboardChart {
  return (DASHBOARD_CHARTS as readonly string[]).includes(raw ?? '') ? (raw as DashboardChart) : 'top';
}
