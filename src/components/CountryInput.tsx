/** País elegido de la lista con buscador y bandera. El valor es el nombre; vacío = sin país. */
import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Modal, FlatList, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { type } from '../design/typography';
import { COUNTRIES, Country, findCountry, flag, searchCountries } from '../utils/phone';

interface Props {
  value: string;
  onChange: (value: string) => void;
  label: string;
  containerStyle?: StyleProp<ViewStyle>;
}

const strings = {
  es: { none: 'Sin país', empty: 'No se encontraron países' },
  en: { none: 'No country', empty: 'No countries found' },
  pt: { none: 'Sem país', empty: 'Nenhum país encontrado' },
};

export const CountryInput: React.FC<Props> = ({ value, onChange, label, containerStyle }) => {
  const { theme } = useTheme();
  const { t, language } = useLanguage();
  const s = strings[language] ?? strings.es;
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const text = theme.colors.onSurface;
  const muted = theme.colors.onSurfaceVariant;
  const nameOf = (country: Country) => country[language as 'es' | 'en' | 'pt'] ?? country.es;
  const selected = findCountry(value);

  const select = (next: string) => {
    onChange(next);
    setOpen(false);
    setSearch('');
  };

  return (
    <View style={containerStyle}>
      <Text style={[theme.typography.labelLarge, styles.label, { color: text }]}>{label}</Text>
      <TouchableOpacity
        style={[styles.field, { borderColor: theme.colors.outline, backgroundColor: theme.colors.surface }]}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || s.none}`}
      >
        <Text style={styles.flag}>{selected ? flag(selected.iso) : '🌐'}</Text>
        <Text numberOfLines={1} style={[styles.body, styles.flex, { color: value ? text : muted }]}>
          {selected ? nameOf(selected) : value || s.none}
        </Text>
        <MaterialCommunityIcons name="chevron-down" size={18} color={muted} />
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setOpen(false)}>
        <View style={styles.overlay}>
          <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}>
            <Text style={[styles.title, { color: text }]}>{t('phone.chooseCountry')}</Text>
            <TextInput
              style={[styles.search, styles.body, { color: text, borderColor: theme.colors.outline }]}
              value={search}
              onChangeText={setSearch}
              placeholder={t('phone.search')}
              placeholderTextColor={muted}
            />
            <FlatList
              style={styles.list}
              data={search.trim() ? searchCountries(search, nameOf) : COUNTRIES}
              keyExtractor={item => item.iso}
              keyboardShouldPersistTaps="handled"
              ListHeaderComponent={value && !search.trim() ? (
                <TouchableOpacity style={styles.option} onPress={() => select('')} accessibilityRole="button">
                  <Text style={styles.flag}>🌐</Text>
                  <Text style={[styles.body, { color: muted }]}>{s.none}</Text>
                </TouchableOpacity>
              ) : null}
              ListEmptyComponent={<Text style={[styles.body, { color: muted }]}>{s.empty}</Text>}
              renderItem={({ item }) => (
                <TouchableOpacity style={styles.option} onPress={() => select(nameOf(item))} accessibilityRole="button">
                  <Text style={styles.flag}>{flag(item.iso)}</Text>
                  <Text style={[styles.body, styles.flex, { color: text }]}>{nameOf(item)}</Text>
                  {selected?.iso === item.iso ? <MaterialCommunityIcons name="check" size={20} color={theme.colors.primary} /> : null}
                </TouchableOpacity>
              )}
            />
            <TouchableOpacity style={[styles.cancel, { borderColor: theme.colors.outline }]} onPress={() => setOpen(false)} accessibilityRole="button">
              <Text style={[styles.body, { color: text }]}>{t('common.cancel')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  label: { fontWeight: '500', marginBottom: 8 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, minHeight: 50 },
  flex: { flex: 1 },
  body: { ...type.body },
  title: { ...type.title },
  flag: { fontSize: 22 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 420, maxHeight: '85%', borderRadius: 24, borderWidth: 1, padding: 18, gap: 12 },
  search: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, minHeight: 48 },
  list: { flexGrow: 0, flexShrink: 1 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  cancel: { borderWidth: 1, borderRadius: 24, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
