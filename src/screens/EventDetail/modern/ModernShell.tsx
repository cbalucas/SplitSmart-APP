import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { type } from '../../../design/typography';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

export interface DetailTab {
  key: string;
  title: string;
  icon: IconName;
  color: string;
}

/** Pestañas del detalle: la activa queda marcada con el fondo de su color. */
export const ModernTabBar: React.FC<{
  tabs: DetailTab[];
  active: string;
  onSelect: (key: string) => void;
}> = ({ tabs, active, onSelect }) => {
  const { theme } = useTheme();

  return (
    <View style={[styles.bar, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}>
      {tabs.map(tab => {
        const isActive = tab.key === active;
        const color = isActive ? tab.color : theme.colors.onSurfaceVariant;
        return (
          <TouchableOpacity
            key={tab.key}
            style={[styles.tab, isActive && { backgroundColor: tab.color + '22' }]}
            onPress={() => onSelect(tab.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
          >
            <MaterialCommunityIcons name={tab.icon} size={22} color={color} />
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={[styles.tabText, { color, fontWeight: isActive ? '700' : '500' }]}
            >
              {tab.title}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

/** Aviso corto de permisos (evento compartido). */
export const Notice: React.FC<{ icon: IconName; color: string; title?: string; text: string }> = ({ icon, color, title, text }) => {
  const { theme } = useTheme();

  return (
    <View style={[styles.notice, { backgroundColor: color + '1A' }]}>
      <MaterialCommunityIcons name={icon} size={20} color={color} />
      <View style={{ flex: 1 }}>
        {title ? <Text style={[styles.noticeTitle, { color }]}>{title}</Text> : null}
        <Text style={[styles.noticeText, { color: theme.colors.onSurface }]}>{text}</Text>
      </View>
    </View>
  );
};

/** Aviso formal cuando el estado del evento no permite cambios. */
export const StatusNotice: React.FC<{ title: string; text: string; color: string }> = ({ title, text, color }) => {
  const { theme } = useTheme();

  return (
    <View
      style={[styles.status, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant, borderLeftColor: color }]}
      accessibilityRole="alert"
    >
      <MaterialCommunityIcons name="information-outline" size={22} color={color} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.statusTitle, { color: theme.colors.onSurface }]}>{title}</Text>
        <Text style={[styles.statusText, { color: theme.colors.onSurfaceVariant }]}>{text}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  status: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginTop: 8, padding: 14, borderRadius: 12, borderWidth: 1, borderLeftWidth: 4 },
  statusTitle: { ...type.body, fontWeight: '700' },
  statusText: { ...type.detail, lineHeight: 17 },
  bar: { flexDirection: 'row', gap: 4, marginHorizontal: 16, marginTop: 10, marginBottom: 4, padding: 4, borderRadius: 18, borderWidth: 1 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 6, paddingHorizontal: 2, borderRadius: 14, minHeight: 50 },
  tabText: { ...type.detail },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginTop: 10, padding: 12, borderRadius: 14 },
  noticeTitle: { ...type.detail, fontWeight: '700' },
  noticeText: { ...type.detail },
});
