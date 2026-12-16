/** Teléfono con selector de país (bandera y nombre). El valor es un solo texto: "+<código><número>". */
import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Modal, FlatList, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { type } from '../design/typography';
import { COUNTRIES, Country, DEFAULT_COUNTRY, buildPhone, changeCountry, flag, parsePhone } from '../utils/phone';

interface Props {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  required?: boolean;
  error?: string;
  containerStyle?: StyleProp<ViewStyle>;
}

const plain = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const PhoneInput: React.FC<Props> = ({ value, onChange, label, required, error, containerStyle }) => {
  const { theme } = useTheme();
  const { t, language } = useLanguage();
  const [picked, setPicked] = useState<Country | undefined>();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const parsed = parsePhone(value, picked);
  // Vacío: se ofrece el país por defecto. Un número viejo sin código no se toca.
  const country = parsed.country ?? (value ? null : picked ?? DEFAULT_COUNTRY);
  const local = parsed.local;
  const text = theme.colors.onSurface;
  const muted = theme.colors.onSurfaceVariant;

  const handleNumber = (typed: string) => {
    const digits = typed.replace(/\D/g, '').slice(0, 16);
    // Con "+" se está escribiendo o pegando el número completo
    if (typed.startsWith('+')) return onChange('+' + digits);
    onChange(country ? buildPhone(country, digits) : digits);
  };

  const select = (next: Country) => {
    setPicked(next);
    setOpen(false);
    setSearch('');
    if (value) onChange(changeCountry(value, next));
  };

  const query = plain(search.trim());
  const results = COUNTRIES.filter(item => !query
    || plain(item[language as 'es' | 'en' | 'pt'] ?? item.es).includes(query)
    || item.dial.startsWith(query.replace('+', '')));

  return (
    <View style={[styles.field, containerStyle]}>
      {label ? <Text style={[styles.label, { color: error ? theme.colors.error : muted }]}>{label}{required ? ' *' : ''}</Text> : null}
      <View style={styles.row}>
        <TouchableOpacity
          style={[styles.box, styles.code, { borderColor: theme.colors.outline }]}
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t('phone.chooseCountry')}
        >
          <Text style={[styles.body, { color: text }]}>{country ? `${flag(country.iso)} +${country.dial}` : '🌐'}</Text>
          <MaterialCommunityIcons name="chevron-down" size={18} color={muted} />
        </TouchableOpacity>
        <TextInput
          style={[styles.box, styles.body, styles.number, { color: text, borderColor: error ? theme.colors.error : theme.colors.outline }]}
          value={local}
          onChangeText={handleNumber}
          keyboardType="phone-pad"
          placeholder={t(country?.iso === 'AR' ? 'phone.placeholderAR' : 'phone.placeholder')}
          placeholderTextColor={muted}
          accessibilityLabel={label}
        />
      </View>
      {error ? <Text style={[styles.label, { color: theme.colors.error }]}>{error}</Text> : null}

      <Modal visible={open} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setOpen(false)}>
        <View style={styles.overlay}>
          <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}>
            <Text style={[styles.title, { color: text }]}>{t('phone.chooseCountry')}</Text>
            <TextInput
              style={[styles.box, styles.body, { color: text, borderColor: theme.colors.outline }]}
              value={search}
              onChangeText={setSearch}
              placeholder={t('phone.search')}
              placeholderTextColor={muted}
            />
            <FlatList
              style={styles.list}
              data={results}
              keyExtractor={item => item.iso}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <TouchableOpacity style={styles.option} onPress={() => select(item)} accessibilityRole="button">
                  <Text style={styles.flag}>{flag(item.iso)}</Text>
                  <Text style={[styles.body, styles.flex, { color: text }]}>{item[language as 'es' | 'en' | 'pt'] ?? item.es}</Text>
                  <Text style={[styles.body, { color: muted }]}>+{item.dial}</Text>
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
  field: { gap: 4 },
  label: { ...type.detail },
  row: { flexDirection: 'row', gap: 8 },
  box: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, minHeight: 48 },
  code: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  number: { flex: 1, minWidth: 0 },
  body: { ...type.body },
  title: { ...type.title },
  flex: { flex: 1 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 420, maxHeight: '85%', borderRadius: 24, borderWidth: 1, padding: 18, gap: 12 },
  list: { flexGrow: 0, flexShrink: 1 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  flag: { fontSize: 22 },
  cancel: { borderWidth: 1, borderRadius: 24, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
