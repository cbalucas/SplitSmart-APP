/** Historial de versiones: la instalada suelta arriba y el resto en un desplegable por año. Solo presentación. */
import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useLanguage } from '../../../context/LanguageContext';
import { type } from '../../../design/typography';
import changelog from '../../../constants/changelog.json';
import { PopupDialog } from '../../../components/modern/PopupDialog';

type Version = { version: string; date: string; sections: { title: string; items: string[] }[] };
const versions = changelog as Version[];

/** La fecha viene escrita ("16 de diciembre de 2026"): el año es el número de 4 cifras. */
const yearOf = (entry: Version) => entry.date.match(/\d{4}/)?.[0] ?? '';

interface Props {
  visible: boolean;
  appVersion: string;
  onClose: () => void;
}

export const ChangelogDialog: React.FC<Props> = ({ visible, appVersion, onClose }) => {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const muted = theme.colors.onSurfaceVariant;
  const text = theme.colors.onSurface;
  const line = theme.colors.outlineVariant;

  const current = versions.find(v => v.version === appVersion) ?? versions[0];
  const groups: { title: string; entries: Version[] }[] = [];
  // El changelog viene de la más nueva a la más vieja: los años quedan en ese orden
  for (const entry of versions) {
    if (entry === current) continue;
    const year = yearOf(entry);
    const last = groups[groups.length - 1];
    if (last?.title === year) last.entries.push(entry);
    else groups.push({ title: year, entries: [entry] });
  }

  // Cada vez que se abre, todo aparece contraído
  useEffect(() => {
    if (visible) {
      setOpenGroup(null);
      setOpen(null);
    }
  }, [visible]);

  const renderVersion = (entry: Version) => {
    const expanded = open === entry.version;
    const isCurrent = entry === current;
    return (
      <View key={entry.version} style={[styles.version, { borderColor: isCurrent ? theme.colors.primary : line }]}>
        <TouchableOpacity
          style={styles.versionHeader}
          onPress={() => setOpen(expanded ? null : entry.version)}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
        >
          <View style={styles.flex}>
            <Text style={[styles.bodyBold, { color: isCurrent ? theme.colors.primary : text }]}>v{entry.version}</Text>
            <Text style={[styles.detail, { color: muted }]}>{entry.date}</Text>
          </View>
          <MaterialCommunityIcons name={expanded ? 'chevron-up' : 'chevron-down'} size={22} color={muted} />
        </TouchableOpacity>
        {expanded ? entry.sections.map(section => (
          <View key={section.title} style={[styles.group, { borderTopColor: line }]}>
            <Text style={[styles.section, { color: muted }]}>{section.title}</Text>
            {section.items.map((item, i) => (
              <View key={i} style={styles.item}>
                <Text style={[styles.body, { color: muted }]}>•</Text>
                <Text style={[styles.body, styles.flex, { color: text }]}>{item}</Text>
              </View>
            ))}
          </View>
        )) : null}
      </View>
    );
  };

  return (
    <PopupDialog visible={visible} title={t('profile.changelogTitle')} icon="tag-multiple" onClose={onClose}>
      {current ? renderVersion(current) : null}
      {groups.map(group => (
        <View key={group.title} style={styles.yearGroup}>
          <TouchableOpacity
            style={[styles.groupHeader, { borderBottomColor: line }]}
            onPress={() => setOpenGroup(openGroup === group.title ? null : group.title)}
            accessibilityRole="button"
            accessibilityState={{ expanded: openGroup === group.title }}
          >
            <Text style={[styles.section, styles.flex, { color: muted }]}>{group.title}</Text>
            <MaterialCommunityIcons name={openGroup === group.title ? 'chevron-up' : 'chevron-down'} size={22} color={muted} />
          </TouchableOpacity>
          {openGroup === group.title ? group.entries.map(renderVersion) : null}
        </View>
      ))}
    </PopupDialog>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  yearGroup: { gap: 8 },
  groupHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, borderBottomWidth: 1 },
  version: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 14 },
  versionHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 },
  group: { borderTopWidth: 1, paddingVertical: 10, gap: 6 },
  item: { flexDirection: 'row', gap: 8 },
  section: { ...type.section },
  body: { ...type.body },
  bodyBold: { ...type.body, fontWeight: '700' },
  detail: { ...type.detail },
});
