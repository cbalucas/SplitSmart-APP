/** Piezas de gráficos: barras animadas de color liso, podio y dona (la dona usa react-native-svg). Solo presentación. */
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Animated, Easing, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '../../context/ThemeContext';

/** Valor que va de 0 a 1 al abrir, con una animación corta */
export const useGrow = (duration = 650): Animated.Value => {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [v, duration]);
  return v;
};

/** Barra horizontal con extremos redondeados que crece al abrir */
export const HBar: React.FC<{ ratio: number; color: string; height?: number }> = ({ ratio, color, height = 10 }) => {
  const { theme } = useTheme();
  const grow = useGrow();
  const width = grow.interpolate({ inputRange: [0, 1], outputRange: ['0%', `${Math.max(0, Math.min(1, ratio)) * 100}%`] });
  return (
    <View style={{ flex: 1, height, borderRadius: height / 2, backgroundColor: theme.colors.outlineVariant, overflow: 'hidden' }}>
      <Animated.View style={{ width, height, borderRadius: height / 2, backgroundColor: color }} />
    </View>
  );
};

/** Barra vertical con extremos redondeados que crece al abrir */
export const VBar: React.FC<{ ratio: number; color: string; maxHeight?: number }> = ({ ratio, color, maxHeight = 80 }) => {
  const grow = useGrow();
  const target = ratio > 0 ? Math.max(6, ratio * maxHeight) : 3;
  const height = grow.interpolate({ inputRange: [0, 1], outputRange: [0, target] });
  return (
    <Animated.View style={{ width: '55%', height, borderTopLeftRadius: 6, borderTopRightRadius: 6, backgroundColor: color, opacity: ratio > 0 ? 1 : 0.3 }} />
  );
};

const AVATAR_COLORS = ['#E91E63', '#9C27B0', '#3F51B5', '#009688', '#FF9800', '#795548', '#607D8B', '#4CAF50'];
const colorFor = (name: string) => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
};

/** Círculo con la inicial de la persona */
export const InitialAvatar: React.FC<{ name: string; size?: number; ring?: string }> = ({ name, size = 36, ring }) => (
  <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colorFor(name), alignItems: 'center', justifyContent: 'center', borderWidth: ring ? 3 : 0, borderColor: ring }}>
    <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: size * 0.42 }}>{(name.trim()[0] || '?').toUpperCase()}</Text>
  </View>
);

const PEDESTAL = [64, 46, 34];
const PEDESTAL_OPACITY = [1, 0.75, 0.55];

export interface RankItem { id: string; name: string; value: number }

/** Podio con los tres primeros (2.º, 1.º, 3.º) y la lista del 4.º en adelante */
export const Podium: React.FC<{ items: RankItem[]; color: string }> = ({ items, color }) => {
  const { theme } = useTheme();
  const grow = useGrow(500);
  const top = items.slice(0, 3);
  const rest = items.slice(3);
  const max = items[0]?.value || 1;
  // Orden visual: plata, oro, bronce
  const order = [1, 0, 2].filter(i => top[i]);
  const lift = grow.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });

  return (
    <View>
      <View style={styles.podium}>
        {order.map(i => {
          const p = top[i];
          return (
            <View key={p.id} style={styles.podiumCol}>
              <InitialAvatar name={p.name} size={i === 0 ? 52 : 44} />
              <Text style={[styles.podiumName, { color: theme.colors.onSurface }]} numberOfLines={1}>{p.name}</Text>
              <Animated.View style={[styles.pedestal, { height: PEDESTAL[i], transform: [{ scaleY: lift }] }]}>
                <View style={[StyleSheet.absoluteFill, { backgroundColor: color, opacity: PEDESTAL_OPACITY[i] }]} />
                <Text style={styles.pedestalText}>{p.value}</Text>
              </Animated.View>
            </View>
          );
        })}
      </View>
      {rest.map((p, k) => (
        <View key={p.id} style={styles.restItem}>
          <View style={styles.restHead}>
            <Text style={[styles.restPos, { color: theme.colors.onSurfaceVariant }]}>{k + 4}</Text>
            <InitialAvatar name={p.name} size={28} />
            <Text style={[styles.restName, { color: theme.colors.onSurface }]} numberOfLines={2}>{p.name}</Text>
            <Text style={[styles.restCount, { color: theme.colors.onSurface }]}>{p.value}</Text>
          </View>
          {/* La barra va debajo del nombre para que el nombre tenga todo el ancho */}
          <View style={styles.restBar}>
            <HBar ratio={p.value / max} color={color} height={8} />
          </View>
        </View>
      ))}
    </View>
  );
};

export interface DonutSlice { key: string; label: string; value: number; color: string }

/** Dona con el reparto y su leyenda con porcentajes */
export const Donut: React.FC<{ slices: DonutSlice[]; centerTop: string; centerBottom: string; size?: number; maxLegend?: number }> = ({ slices, centerTop, centerBottom, size = 150, maxLegend = 99 }) => {
  const { theme } = useTheme();
  const grow = useGrow(800);
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const id = grow.addListener(({ value }) => setProgress(value));
    return () => grow.removeListener(id);
  }, [grow]);

  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const stroke = Math.round(size * 0.15), radius = (size - stroke) / 2, circ = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <View>
      <View style={[styles.donutBox, { width: size, height: size }]}>
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <Circle cx={size / 2} cy={size / 2} r={radius} stroke={theme.colors.outlineVariant} strokeWidth={stroke} fill="none" />
          {total > 0 && slices.map(s => {
            const len = (s.value / total) * circ * progress;
            const dash = `${Math.max(0, len - 1.5)} ${circ}`;
            const el = (
              <Circle
                key={s.key}
                cx={size / 2} cy={size / 2} r={radius}
                stroke={s.color} strokeWidth={stroke} fill="none"
                strokeDasharray={dash}
                strokeDashoffset={-offset}
                strokeLinecap="butt"
                rotation={-90} origin={`${size / 2}, ${size / 2}`}
              />
            );
            offset += (s.value / total) * circ * progress;
            return el;
          })}
        </Svg>
        <View style={[styles.donutCenter, { width: size * 0.66 }]} pointerEvents="none">
          <Text style={[styles.donutTop, { color: theme.colors.onSurface, fontSize: size < 130 ? 13 : 16 }]} numberOfLines={1} adjustsFontSizeToFit>{centerTop}</Text>
          <Text style={[styles.donutBottom, { color: theme.colors.onSurfaceVariant }]}>{centerBottom}</Text>
        </View>
      </View>
      {slices.slice(0, maxLegend).map(s => (
        <View key={s.key} style={styles.legendRow}>
          <View style={[styles.dot, { backgroundColor: s.color }]} />
          <Text style={[styles.legendName, { color: theme.colors.onSurface }]} numberOfLines={1}>{s.label}</Text>
          <Text style={[styles.legendPct, { color: theme.colors.onSurface }]}>{total > 0 ? Math.round((s.value / total) * 100) : 0}%</Text>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  podium: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 10, paddingTop: 4, paddingBottom: 8 },
  podiumCol: { flex: 1, alignItems: 'center', gap: 3 },
  podiumName: { fontSize: 12, fontWeight: '600', maxWidth: '100%' },
  pedestal: { width: '100%', overflow: 'hidden', borderTopLeftRadius: 8, borderTopRightRadius: 8, alignItems: 'center', justifyContent: 'center', transformOrigin: 'bottom' as any },
  pedestalText: { color: '#FFFFFF', fontWeight: '800', fontSize: 18 },
  restItem: { paddingVertical: 6 },
  restHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  restBar: { marginTop: 5, marginLeft: 26 },
  restPos: { width: 18, textAlign: 'center', fontWeight: '700' },
  restName: { flex: 1, fontSize: 13 },
  restCount: { width: 22, textAlign: 'right', fontWeight: '600' },
  donutBox: { alignSelf: 'center', width: 150, height: 150, marginVertical: 6, alignItems: 'center', justifyContent: 'center' },
  donutCenter: { position: 'absolute', alignItems: 'center', width: 100 },
  donutTop: { fontSize: 16, fontWeight: '800' },
  donutBottom: { fontSize: 11 },
  legendRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 3, gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  legendName: { flex: 1, fontSize: 13 },
  legendPct: { fontWeight: '700', fontSize: 13 },
});
