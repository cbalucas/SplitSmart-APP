import { parseDashboardChart } from '../src/utils/dashboardChart';

describe('parseDashboardChart', () => {
  it('el top 10 es el predeterminado', () => {
    expect(parseDashboardChart(null)).toBe('top');
    expect(parseDashboardChart('cualquier cosa')).toBe('top');
  });
  it('respeta lo elegido', () => {
    expect(parseDashboardChart('categories')).toBe('categories');
    expect(parseDashboardChart('top')).toBe('top');
  });
});
