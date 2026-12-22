/** Estadísticas y gráficos del usuario (Perfil → Datos). Barras hechas con Views, sin librerías. */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { PopupBlock, PopupRow, PopupText } from './PopupDialog';
import { VBar, Podium, Donut } from './charts';
import type { UserStats, TopFriend, DataStats, CategoryTotal } from '../../utils/userStats';

const S = {
  es: {
    avgTitle: 'Promedios', changeChart: 'Tocá para cambiar el gráfico', chooseChart: 'Elegí qué gráfico mostrar en el Inicio',
    note: 'Los cálculos suman todos tus eventos, en todos sus estados (activos, bloqueados y cerrados).',
    empty: 'Todavía no hay datos para calcular.',
    months: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
    monthsFull: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
    categories: { comida: 'Comida', transporte: 'Transporte', alojamiento: 'Alojamiento', entretenimiento: 'Entretenimiento', compras: 'Compras', salud: 'Salud', educacion: 'Educación', otros: 'Otros' } as Record<string, string>,
    general: 'General', states: 'Eventos por estado', money: 'Dinero', records: 'Récords y hábitos',
    events: 'Eventos', active: 'Abiertos', locked: 'Bloqueados', closed: 'Cerrados', expenses: 'Gastos cargados', friends: 'Amigos', people: 'Personas que ingresaron con un código',
    perMonth: 'Eventos por mes (promedio)', expPerEvent: 'Cantidad de gastos por evento (promedio)', noExpenses: 'Eventos sin gastos', since: 'Usando la app desde', monthsUsed: 'Meses de uso',
    total: 'Total gastado', biggestExpense: 'Gasto más grande', priciest: 'Evento más caro', crowded: 'Evento con más gente', busyMonth: 'Mes con más eventos', peopleN: '{n} personas',
    top: 'Top 10: quién está más veces en los eventos', topHint: 'Cantidad de eventos compartidos.',
    chartMonth: 'Eventos por mes (últimos 6)', chartPeople: 'Participantes en tus últimos eventos', chartCost: 'Pago por persona en tus últimos eventos', chartCat: 'En qué se va la plata',
    avgPeople: 'Promedio de participantes por evento', avgPerPerson: 'Promedio de pago por persona', avgPerEvent: 'Promedio de gasto por evento', mixed: 'Las monedas no se mezclan: se usa la más frecuente.',
  },
  en: {
    avgTitle: 'Averages', changeChart: 'Tap to change the chart', chooseChart: 'Choose which chart to show on Home',
    note: 'Calculations add up all your events, in every status (active, locked and closed).',
    empty: 'Not enough data yet.',
    months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    monthsFull: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    categories: { comida: 'Food', transporte: 'Transport', alojamiento: 'Accommodation', entretenimiento: 'Entertainment', compras: 'Shopping', salud: 'Health', educacion: 'Education', otros: 'Others' } as Record<string, string>,
    general: 'General', states: 'Events by status', money: 'Money', records: 'Records and habits',
    events: 'Events', active: 'Open', locked: 'Locked', closed: 'Closed', expenses: 'Expenses added', friends: 'Friends', people: 'People who joined with a code',
    perMonth: 'Events per month (average)', expPerEvent: 'Number of expenses per event (average)', noExpenses: 'Events without expenses', since: 'Using the app since', monthsUsed: 'Months of use',
    total: 'Total spent', biggestExpense: 'Biggest expense', priciest: 'Most expensive event', crowded: 'Event with most people', busyMonth: 'Month with most events', peopleN: '{n} people',
    top: 'Top 10: who is in the most events', topHint: 'Number of shared events.',
    chartMonth: 'Events per month (last 6)', chartPeople: 'Participants in your latest events', chartCost: 'Payment per person in your latest events', chartCat: 'Where the money goes',
    avgPeople: 'Average participants per event', avgPerPerson: 'Average payment per person', avgPerEvent: 'Average spending per event', mixed: 'Currencies are not mixed: the most frequent one is used.',
  },
  pt: {
    avgTitle: 'Médias', changeChart: 'Toque para trocar o gráfico', chooseChart: 'Escolha qual gráfico mostrar no Início',
    note: 'Os cálculos somam todos os seus eventos, em todos os estados (ativos, bloqueados e fechados).',
    empty: 'Ainda não há dados para calcular.',
    months: ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'],
    monthsFull: ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'],
    categories: { comida: 'Comida', transporte: 'Transporte', alojamiento: 'Acomodação', entretenimiento: 'Entretenimento', compras: 'Compras', salud: 'Saúde', educacion: 'Educação', otros: 'Outros' } as Record<string, string>,
    general: 'Geral', states: 'Eventos por estado', money: 'Dinheiro', records: 'Recordes e hábitos',
    events: 'Eventos', active: 'Abertos', locked: 'Bloqueados', closed: 'Fechados', expenses: 'Despesas lançadas', friends: 'Amigos', people: 'Pessoas que entraram com um código',
    perMonth: 'Eventos por mês (média)', expPerEvent: 'Quantidade de despesas por evento (média)', noExpenses: 'Eventos sem despesas', since: 'Usando o app desde', monthsUsed: 'Meses de uso',
    total: 'Total gasto', biggestExpense: 'Maior despesa', priciest: 'Evento mais caro', crowded: 'Evento com mais gente', busyMonth: 'Mês com mais eventos', peopleN: '{n} pessoas',
    top: 'Top 10: quem está mais vezes nos eventos', topHint: 'Quantidade de eventos compartilhados.',
    chartMonth: 'Eventos por mês (últimos 6)', chartPeople: 'Participantes nos seus últimos eventos', chartCost: 'Pagamento por pessoa nos seus últimos eventos', chartCat: 'Para onde vai o dinheiro',
    avgPeople: 'Média de participantes por evento', avgPerPerson: 'Média de pagamento por pessoa', avgPerEvent: 'Média de gasto por evento', mixed: 'As moedas não se misturam: usa-se a mais frequente.',
  },
};

const CAT_COLORS = ['#3F51B5', '#FF9800', '#4CAF50', '#E91E63', '#009688', '#9C27B0'];

const money = (n: number, currency: string) =>
  `${currency} ${n.toLocaleString('es-AR', { maximumFractionDigits: 0 })}`;

export const useS = () => {
  const { language } = useLanguage();
  return S[language] ?? S.es;
};

/** Estadísticas: números y récords (sin gráficos) */
export const UserDataStats: React.FC<{ data: DataStats; friends: number }> = ({ data, friends }) => {
  const s = useS();
  if (data.events === 0) return <PopupText muted>{s.empty}</PopupText>;
  const since = data.firstEvent !== undefined
    ? `${s.monthsFull[new Date(data.firstEvent).getMonth()]} ${new Date(data.firstEvent).getFullYear()}`
    : '—';

  return (
    <>
      <PopupText muted>{s.note}</PopupText>
      <PopupBlock title={s.general}>
        <PopupRow icon="calendar-multiple" label={s.events} value={String(data.events)} />
        <PopupRow icon="cash-multiple" label={s.expenses} value={String(data.expenses)} />
        <PopupRow icon="account-multiple" label={s.friends} value={String(friends)} />
        <PopupRow icon="account-heart" label={s.people} value={data.people === null ? '—' : String(data.people)} />
      </PopupBlock>
      <PopupBlock title={s.states}>
        <PopupRow icon="lock-open-variant" label={s.active} value={String(data.active)} />
        <PopupRow icon="lock" label={s.locked} value={String(data.locked)} />
        <PopupRow icon="archive" label={s.closed} value={String(data.closed)} />
      </PopupBlock>
      {data.totals.length > 0 ? (
        <PopupBlock title={s.money}>
          {data.totals.map(t => <PopupRow key={t.currency} icon="cash" label={`${s.total} (${t.currency})`} value={money(t.total, t.currency)} />)}
          <PopupRow icon="chart-timeline-variant" label={s.expPerEvent} value={data.avgExpensesPerEvent.toFixed(1)} />
          <PopupRow icon="calendar-blank-outline" label={s.noExpenses} value={String(data.eventsWithoutExpenses)} />
        </PopupBlock>
      ) : null}
      <PopupBlock title={s.records}>
        <PopupRow icon="calendar-start" label={s.since} value={since} />
        <PopupRow icon="calendar-clock" label={s.monthsUsed} value={String(data.monthsActive)} />
        <PopupRow icon="chart-timeline-variant" label={s.perMonth} value={(data.events / Math.max(1, data.monthsActive)).toFixed(1)} />
        {data.biggestExpense ? <PopupRow icon="trophy-outline" label={`${s.biggestExpense}: ${data.biggestExpense.description || data.biggestExpense.event}`} value={money(data.biggestExpense.amount, data.biggestExpense.currency)} /> : null}
        {data.priciestEvent ? <PopupRow icon="star-outline" label={`${s.priciest}: ${data.priciestEvent.name}`} value={money(data.priciestEvent.total, data.priciestEvent.currency)} /> : null}
        {data.biggestEvent ? <PopupRow icon="account-group" label={`${s.crowded}: ${data.biggestEvent.name}`} value={s.peopleN.replace('{n}', String(data.biggestEvent.participants))} /> : null}
        {data.busiestMonth ? <PopupRow icon="calendar-star" label={s.busyMonth} value={`${s.monthsFull[data.busiestMonth.month]} (${data.busiestMonth.count})`} /> : null}
      </PopupBlock>
    </>
  );
};

interface Bar { label: string; value: number; text: string }

const BarChart: React.FC<{ bars: Bar[]; color: string }> = ({ bars, color }) => {
  const { theme } = useTheme();
  const max = Math.max(...bars.map(b => b.value), 0);
  return (
    <View style={styles.chart}>
      {bars.map((b, i) => (
        <View key={i} style={styles.col}>
          <Text style={[styles.value, { color: theme.colors.onSurface }]} numberOfLines={1}>{b.text}</Text>
          <View style={styles.track}>
            <VBar ratio={max > 0 ? b.value / max : 0} color={color} />
          </View>
          <Text style={[styles.label, { color: theme.colors.onSurfaceVariant }]} numberOfLines={1}>{b.label}</Text>
        </View>
      ))}
    </View>
  );
};

export interface ChartProps { stats: UserStats; top?: TopFriend[]; categories?: CategoryTotal[] }

export type ChartId = 'top' | 'month' | 'people' | 'cost' | 'categories';
const CHART_IDS: ChartId[] = ['top', 'month', 'people', 'cost', 'categories'];

/** Título de cada gráfico (el de costos y categorías lleva la moneda) */
export const chartTitle = (id: ChartId, s: ReturnType<typeof useS>, stats: UserStats): string => {
  const cur = stats.byCurrency[0]?.currency;
  switch (id) {
    case 'top': return s.top;
    case 'month': return s.chartMonth;
    case 'people': return s.chartPeople;
    case 'cost': return `${s.chartCost}${cur ? ` (${cur})` : ''}`;
    case 'categories': return `${s.chartCat}${cur ? ` (${cur})` : ''}`;
  }
};

/** Contenido de un gráfico. `bare`: sin promedios al pie (en el Inicio van aparte). */
export const ChartContent: React.FC<ChartProps & { id: ChartId; bare?: boolean }> = ({ id, stats, top = [], categories = [], bare }) => {
  const { theme } = useTheme();
  const s = useS();
  const main = stats.byCurrency[0];
  const short = (name: string) => (name.length > 6 ? `${name.slice(0, 5)}…` : name);
  const catTotal = categories.reduce((sum, c) => sum + c.total, 0);

  if (id === 'top') {
    if (top.length === 0) return <PopupText muted>{s.empty}</PopupText>;
    return (
      <>
        <Podium items={top.map(f => ({ id: f.id, name: f.name, value: f.events }))} color={theme.colors.primary} />
        <PopupText muted>{s.topHint}</PopupText>
      </>
    );
  }
  if (id === 'month') {
    return <BarChart color={theme.colors.primary} bars={stats.perMonth.map(m => ({ label: s.months[m.month], value: m.count, text: String(m.count) }))} />;
  }
  if (id === 'people') {
    return (
      <>
        <BarChart color="#FF9800" bars={stats.recent.map(e => ({ label: short(e.name), value: e.participants, text: String(e.participants) }))} />
        {bare ? null : <PopupRow icon="account-group" label={s.avgPeople} value={stats.avgParticipants.toFixed(1)} />}
      </>
    );
  }
  if (id === 'cost') {
    const bars = stats.recent
      .filter(e => e.currency === main?.currency && e.perPerson > 0)
      .map(e => ({ label: short(e.name), value: e.perPerson, text: Math.round(e.perPerson).toLocaleString('es-AR') }));
    if (!main || bars.length === 0) return <PopupText muted>{s.empty}</PopupText>;
    return (
      <>
        <BarChart color="#4CAF50" bars={bars} />
        {bare ? null : (
          <>
            <PopupRow icon="cash" label={s.avgPerPerson} value={money(main.avgPerPerson, main.currency)} />
            <PopupRow icon="cash-multiple" label={s.avgPerEvent} value={money(main.avgTotal, main.currency)} />
            {stats.byCurrency.length > 1 ? <PopupText muted>{s.mixed}</PopupText> : null}
          </>
        )}
      </>
    );
  }
  if (categories.length === 0 || !main) return <PopupText muted>{s.empty}</PopupText>;
  return (
    <Donut
      centerTop={money(catTotal, main.currency)}
      centerBottom={s.total}
      slices={categories.map((c, k) => ({ key: c.category, label: s.categories[c.category] ?? c.category, value: c.total, color: CAT_COLORS[k % CAT_COLORS.length] }))}
    />
  );
};

/** Gráficos de Perfil: cada dato aparece una sola vez */
export const UserStatsCharts: React.FC<ChartProps> = ({ stats, top = [], categories = [] }) => {
  const s = useS();
  if (stats.recent.length === 0) return <PopupText muted>{s.empty}</PopupText>;

  return (
    <>
      <PopupText muted>{s.note}</PopupText>
      {CHART_IDS.filter(id => id !== 'top' || top.length > 0).map(id => (
        <PopupBlock key={id} title={chartTitle(id, s, stats)}>
          <ChartContent id={id} stats={stats} top={top} categories={categories} />
        </PopupBlock>
      ))}
    </>
  );
};

const styles = StyleSheet.create({
  chart: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingTop: 4 },
  col: { flex: 1, alignItems: 'center' },
  track: { height: 80, justifyContent: 'flex-end', width: '100%', alignItems: 'center' },
  value: { fontSize: 11, fontWeight: '600', marginBottom: 2 },
  label: { fontSize: 10, marginTop: 4 },
});
