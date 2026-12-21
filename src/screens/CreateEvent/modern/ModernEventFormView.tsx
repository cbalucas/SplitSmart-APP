import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useLanguage } from '../../../context/LanguageContext';
import { Input } from '../../../components';
import { Group, Row } from '../../../components/modern/parts';
import { DateChips } from '../../../components/modern/DateChips';
import TutorialOverlay, { TourStep } from '../../../components/TutorialOverlay';
import { type } from '../../../design/typography';
import type { createEventLanguage } from '../language';
import type { EventFormData } from '../types';
import { modernStrings } from './strings';
import { isLink, joinLocation, needsPlace } from '../../../utils/mapsLink';
import { CountryInput } from '../../../components/CountryInput';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

/** Solo presentación: el estado, la validación y el guardado son los de la pantalla clásica. */
interface Props {
  labels: typeof createEventLanguage['es'];
  form: EventFormData;
  errors: Record<string, string>;
  isEditing: boolean;
  onChange: (field: keyof EventFormData, value: any) => void;
  onPickDate: () => void;
  onOpenMaps: (address: string) => void;
  addSelf: boolean;
  onToggleSelf: () => void;
  canSubmit: boolean;
  onSubmit: () => void;
  onCancel: () => void;
  tour: {
    visible: boolean;
    step: number;
    onNext: () => void;
    onPrev: () => void;
    onClose: () => void;
  };
}

const CURRENCIES = [
  { code: 'ARS', flag: '🇦🇷' },
  { code: 'USD', flag: '🇺🇸' },
  { code: 'EUR', flag: '🇪🇺' },
  { code: 'BRL', flag: '🇧🇷' },
] as const;

export const ModernEventFormView: React.FC<Props> = (props) => {
  const { theme } = useTheme();
  const { language } = useLanguage();
  const s = modernStrings[language] ?? modernStrings.es;
  const { labels, form } = props;

  const scrollRef = React.useRef<ScrollView>(null);
  const basicRef = React.useRef<View>(null);
  const optionsRef = React.useRef<View>(null);
  const footerRef = React.useRef<View>(null);
  const optionsY = React.useRef(0);

  const tone = theme.isDark
    ? { blue: '#64B5F6', green: '#81C784', orange: '#FFB74D', red: '#E57373', violet: '#B39DDB', amber: '#FFD54F', grey: '#B0BEC5' }
    : { blue: '#1E88E5', green: '#2E7D32', orange: '#EF6C00', red: '#E53935', violet: '#7C3AED', amber: '#F9A825', grey: '#607D8B' };

  const categories: { key: EventFormData['category']; label: string; icon: IconName; color: string }[] = [
    { key: 'viaje', label: labels.form.categories.travel, icon: 'airplane', color: tone.blue },
    { key: 'casa', label: labels.form.categories.home, icon: 'home', color: tone.green },
    { key: 'cena', label: labels.form.categories.dinner, icon: 'food', color: tone.orange },
    { key: 'trabajo', label: labels.form.categories.work, icon: 'briefcase', color: tone.violet },
    { key: 'evento', label: labels.form.categories.event, icon: 'calendar', color: tone.red },
    { key: 'otro', label: labels.form.categories.other, icon: 'dots-horizontal', color: tone.grey },
  ];

  // Los textos clásicos traen un emoji adelante; acá va el ícono
  const noEmoji = (text: string) => text.replace(/^\S+\s/, '');
  const visibility: { key: EventFormData['eventType']; label: string; hint: string; icon: IconName; color: string }[] = [
    { key: 'public', label: noEmoji(labels.form.publicEvent), hint: labels.form.publicEventDescription, icon: 'earth', color: tone.blue },
    { key: 'private', label: noEmoji(labels.form.privateEvent), hint: labels.form.privateEventDescription, icon: 'lock-outline', color: tone.amber },
  ];

  const place = needsPlace({ address: form.location, city: form.city, country: form.country });
  const pending = [!form.name.trim() && s.name, !form.startDate && s.date, place.city && s.theCity, place.country && s.theCountry].filter(Boolean) as string[];
  const missing = pending.length > 1 ? `${pending.slice(0, -1).join(', ')} ${s.and} ${pending[pending.length - 1]}` : pending[0] ?? '';
  const required = form.location.trim() ? ' *' : '';

  /** Estilo común de todo lo que se elige tocando */
  const choice = (active: boolean) => ({
    borderColor: active ? theme.colors.primary : theme.colors.outlineVariant,
    backgroundColor: active ? theme.colors.primary + '1A' : theme.colors.surface,
  });

  const tourSteps: TourStep[] = [
    { ref: basicRef, titleKey: 'tour.createModern.basic.title', descKey: 'tour.createModern.basic.desc', popupPosition: 'below', onBeforeShow: () => scrollRef.current?.scrollTo({ y: 0, animated: true }), delay: 400 },
    { ref: optionsRef, titleKey: 'tour.createModern.options.title', descKey: 'tour.createModern.options.desc', popupPosition: 'center', onBeforeShow: () => scrollRef.current?.scrollTo({ y: optionsY.current, animated: true }), delay: 400 },
    { ref: footerRef, titleKey: 'tour.createModern.save.title', descKey: 'tour.createModern.save.desc', popupPosition: 'above' },
  ];

  return (
    <View style={styles.flex}>
      <ScrollView ref={scrollRef} style={styles.flex} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View ref={basicRef} collapsable={false} style={styles.basic}>
          <Input
            label={labels.form.eventName}
            placeholder={labels.form.eventNamePlaceholder}
            value={form.name}
            onChangeText={text => props.onChange('name', text)}
            icon="pencil"
            maxLength={50}
            required
            error={props.errors.name}
          />

          <View>
            <Text style={[styles.label, { color: props.errors.startDate ? theme.colors.error : theme.colors.onSurfaceVariant }]}>{labels.form.startDate} *</Text>
            <DateChips
              value={form.startDate}
              labels={{ today: s.today, yesterday: s.yesterday, other: s.otherDate }}
              onChange={date => props.onChange('startDate', date)}
              onPickOther={props.onPickDate}
            />
          </View>

          <Input
            label={labels.form.location}
            placeholder={labels.form.locationPlaceholder}
            value={form.location}
            onChangeText={text => {
              props.onChange('location', text);
              if (isLink(text)) {
                props.onChange('city', '');
                props.onChange('country', '');
              }
            }}
            icon="map-marker-outline"
            rightIcon={form.location.trim() ? 'map-search-outline' : undefined}
            onRightIconPress={() => props.onOpenMaps(joinLocation({ address: form.location, city: form.city, country: form.country }))}
          />

          {isLink(form.location) ? null : (
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
            <Input
              containerStyle={{ flex: 1 }}
              label={`${s.city}${required}`}
              value={form.city}
              onChangeText={text => props.onChange('city', text)}
              icon="city-variant-outline"
              maxLength={40}
            />
            <CountryInput
              containerStyle={{ flex: 1 }}
              label={`${s.country}${required}`}
              value={form.country}
              onChange={value => props.onChange('country', value)}
            />
          </View>
          )}

          <Input
            label={labels.form.description}
            placeholder={labels.form.descriptionPlaceholder}
            value={form.description}
            onChangeText={text => props.onChange('description', text)}
            multiline
            numberOfLines={3}
            maxLength={200}
            error={props.errors.description}
          />
        </View>

        <View ref={optionsRef} collapsable={false} onLayout={event => { optionsY.current = event.nativeEvent.layout.y; }}>
          <Group title={s.options}>
            <View style={styles.block}>
              <Text style={[styles.label, { color: theme.colors.onSurfaceVariant }]}>{s.currency}</Text>
              <View style={styles.line}>
                {CURRENCIES.map(currency => {
                  const active = form.currency === currency.code;
                  return (
                    <TouchableOpacity key={currency.code} style={[styles.chip, choice(active)]} onPress={() => props.onChange('currency', currency.code)} accessibilityRole="button" accessibilityState={{ selected: active }}>
                      <Text style={styles.flag}>{currency.flag}</Text>
                      <Text style={[styles.chipText, { color: theme.colors.onSurface }]}>{currency.code}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={styles.block}>
              <Text style={[styles.label, { color: theme.colors.onSurfaceVariant }]}>{s.visibility}</Text>
              <View style={styles.line}>
                {visibility.map(option => {
                  const active = form.eventType === option.key;
                  return (
                    <TouchableOpacity key={option.key} style={[styles.chip, choice(active)]} onPress={() => props.onChange('eventType', option.key)} accessibilityRole="button" accessibilityState={{ selected: active }}>
                      <MaterialCommunityIcons name={option.icon} size={18} color={option.color} />
                      <Text style={[styles.chipText, { color: theme.colors.onSurface }]}>{option.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <Text style={[styles.hint, { color: theme.colors.onSurfaceVariant }]}>{visibility.find(option => option.key === form.eventType)?.hint}</Text>
            </View>

            <View style={styles.block}>
              <Text style={[styles.label, { color: theme.colors.onSurfaceVariant }]}>{s.category}</Text>
              <View style={styles.grid}>
                {categories.map(category => {
                  const active = form.category === category.key;
                  return (
                    <TouchableOpacity key={category.key} style={[styles.tile, choice(active)]} onPress={() => props.onChange('category', category.key)} accessibilityRole="button" accessibilityState={{ selected: active }}>
                      <MaterialCommunityIcons name={category.icon} size={22} color={category.color} />
                      <Text numberOfLines={1} style={[styles.chipText, { color: theme.colors.onSurface }]}>{category.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {!props.isEditing ? (
              <Row icon="account-plus-outline" label={labels.form.addSelfParticipant} hint={labels.form.addSelfParticipantDesc} checked={props.addSelf} onPress={props.onToggleSelf} />
            ) : null}
          </Group>
        </View>
      </ScrollView>

      <View ref={footerRef} collapsable={false} style={[styles.footer, { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.outlineVariant }]}>
        {missing ? <Text style={[styles.missing, { color: theme.colors.onSurfaceVariant }]}>{s.missing} {missing}</Text> : null}
        <View style={styles.line}>
          <TouchableOpacity style={[styles.button, { borderColor: theme.colors.outline }]} onPress={props.onCancel} accessibilityRole="button">
            <Text style={[styles.buttonText, { color: theme.colors.onSurface }]}>{labels.actions.cancel}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.button, styles.submit, { borderColor: theme.colors.primary, backgroundColor: theme.colors.primary }, !props.canSubmit && styles.disabled]}
            onPress={props.onSubmit}
            disabled={!props.canSubmit}
            accessibilityRole="button"
            accessibilityState={{ disabled: !props.canSubmit }}
          >
            <Text style={[styles.buttonText, { color: theme.colors.onPrimary }]}>{props.isEditing ? s.save : s.create}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <TutorialOverlay
        visible={props.tour.visible}
        steps={tourSteps}
        currentStep={props.tour.step}
        onNext={props.tour.onNext}
        onPrev={props.tour.onPrev}
        onClose={props.tour.onClose}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingTop: 16, paddingBottom: 8 },
  basic: { paddingHorizontal: 16, gap: 12, marginBottom: 18 },
  label: { ...type.detail, fontWeight: '700', marginBottom: 6 },
  line: { flexDirection: 'row', gap: 8 },
  chip: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderWidth: 1, borderRadius: 12, minHeight: 44, paddingHorizontal: 6 },
  chipText: { ...type.detail, fontWeight: '700', flexShrink: 1 },
  flag: { fontSize: 16 },
  block: { padding: 14 },
  hint: { ...type.detail, marginTop: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  tile: { width: '31.5%', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 12, paddingVertical: 10 },
  footer: { borderTopWidth: 1, paddingHorizontal: 16, paddingVertical: 10 },
  missing: { ...type.detail, textAlign: 'center', marginBottom: 8 },
  button: { flex: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 24, minHeight: 48 },
  submit: { flex: 2 },
  disabled: { opacity: 0.45 },
  buttonText: { ...type.body, fontWeight: '700' },
});
