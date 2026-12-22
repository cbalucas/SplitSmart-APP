/** Después de los pagos pendientes, cada uno en su fila: los promedios y un gráfico a elección (top 10 por defecto o reparto por categoría). */
import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useDashboardChart } from '../../../hooks/useDashboardChart';
import { useUserStats } from '../../../hooks/useUserStats';
import { ChartContent, chartTitle, useS } from '../../../components/modern/UserStatsCharts';
import { PopupDialog, PopupBlock, PopupRow } from '../../../components/modern/PopupDialog';
import { DASHBOARD_CHARTS } from '../../../utils/dashboardChart';

export const DashboardCharts: React.FC = () => {
  const { theme } = useTheme();
  const s = useS();
  const { choice, choose } = useDashboardChart();
  const { stats, top, categories } = useUserStats(true);
  const [picking, setPicking] = useState(false);
  if (!stats || stats.recent.length === 0) return null;

  const main = stats.byCurrency[0];
  const money = (n: number) => `${main.currency} ${n.toLocaleString('es-AR', { maximumFractionDigits: 0 })}`;
  const card = { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant };

  const avg = (icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'], label: string, value: string) => (
    <View style={styles.avgRow}>
      <MaterialCommunityIcons name={icon} size={20} color={theme.colors.primary} />
      <Text style={[styles.avgLabel, { color: theme.colors.onSurface }]}>{label}</Text>
      <Text style={[styles.avgValue, { color: theme.colors.onSurface }]}>{value}</Text>
    </View>
  );

  return (
    <>
      <View style={[styles.card, card]}>
        <Text style={[styles.title, { color: theme.colors.onSurfaceVariant }]}>{s.avgTitle}</Text>
        {avg('account-group', s.avgPeople, stats.avgParticipants.toFixed(1))}
        {avg('cash', s.avgPerPerson, main ? money(main.avgPerPerson) : '—')}
        {avg('cash-multiple', s.avgPerEvent, main ? money(main.avgTotal) : '—')}
      </View>

      <TouchableOpacity style={[styles.card, card]} onPress={() => setPicking(true)} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={s.changeChart}>
        <View style={styles.head}>
          <Text style={[styles.title, { color: theme.colors.onSurfaceVariant }]} numberOfLines={2}>{chartTitle(choice, s, stats)}</Text>
          <MaterialCommunityIcons name="swap-horizontal" size={20} color={theme.colors.onSurfaceVariant} />
        </View>
        <ChartContent id={choice} stats={stats} top={top} categories={categories} bare />
        <Text style={[styles.hint, { color: theme.colors.onSurfaceVariant }]}>{s.changeChart}</Text>
      </TouchableOpacity>

      <PopupDialog visible={picking} title={s.chooseChart} icon="chart-donut" onClose={() => setPicking(false)}>
        <PopupBlock>
          {DASHBOARD_CHARTS.map(id => (
            <PopupRow
              key={id}
              icon={choice === id ? 'radiobox-marked' : 'radiobox-blank'}
              label={chartTitle(id, s, stats)}
              onPress={() => { choose(id); setPicking(false); }}
            />
          ))}
        </PopupBlock>
      </PopupDialog>
    </>
  );
};

const styles = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: 1, padding: 12, gap: 6 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  hint: { fontSize: 11, textAlign: 'center' },
  avgRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  avgLabel: { flex: 1, fontSize: 14 },
  avgValue: { fontSize: 15, fontWeight: '700' },
});
