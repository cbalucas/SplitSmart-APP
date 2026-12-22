/** Popup para pasar actividades de Organización a Gastos. */
import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Modal, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { type } from '../../../design/typography';
import { Activity, Expense, Participant } from '../../../types';
import { activityCategory, expenseIcon, isActivityLoaded } from '../../../utils/expenseFromActivity';
import { categoryColor } from '../../CreateExpense/types';
import { EXPENSES_COLOR } from './ModernExpensesView';
import { ModernDetailStrings } from './strings';
import { byName } from '../../../utils/sortByName';
import { displayName, matchesPerson } from '../../../utils/displayName';

export interface ActivitySelection {
  activity: Activity;
  payerIds: string[];
}

interface Props {
  strings: ModernDetailStrings;
  visible: boolean;
  activities: Activity[];
  expenses: Expense[];
  participants: Participant[];
  saving: boolean;
  onAdd: (selection: ActivitySelection[]) => void;
  onClose: () => void;
}

export const ActivityExpensesDialog: React.FC<Props> = ({ strings, visible, activities, expenses, participants, saving, onAdd, onClose }) => {
  const { theme } = useTheme();
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [payers, setPayers] = useState<Record<string, string>>({});
  const muted = theme.colors.onSurfaceVariant;
  const text = theme.colors.onSurface;
  const line = theme.colors.outlineVariant;

  useEffect(() => {
    if (visible) {
      setChecked(new Set());
      setPayers({});
    }
  }, [visible]);

  const people = participants.filter(p => !p.parentParticipantId).sort(byName);
  const assigned = (activity: Activity) =>
    (activity.assignedParticipantIds || []).filter(id => participants.some(p => p.id === id));
  // Sin nadie asignado, el pagador se elige acá
  const payersOf = (activity: Activity) => {
    const ids = assigned(activity);
    if (ids.length > 0) return ids;
    return payers[activity.id] ? [payers[activity.id]] : [];
  };

  const pending = activities.filter(a => !isActivityLoaded(a, expenses));
  const selected = pending.filter(a => checked.has(a.id));
  const missingPayer = selected.some(a => payersOf(a).length === 0);
  const allChecked = pending.length > 0 && selected.length === pending.length;
  const disabled = selected.length === 0 || missingPayer || saving;

  const toggle = (id: string) => {
    const next = new Set(checked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setChecked(next);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: line }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: text }]}>{strings.fromOrganization}</Text>
            <Text style={[styles.detail, { color: muted }]}>{strings.fromOrganizationHint}</Text>
          </View>

          {pending.length > 1 ? (
            <TouchableOpacity
              style={styles.row}
              onPress={() => setChecked(allChecked ? new Set() : new Set(pending.map(a => a.id)))}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: allChecked }}
            >
              <MaterialCommunityIcons name={allChecked ? 'checkbox-marked' : 'checkbox-blank-outline'} size={22} color={allChecked ? EXPENSES_COLOR : muted} />
              <Text style={[styles.bodyBold, { color: text }]}>{strings.selectAll}</Text>
            </TouchableOpacity>
          ) : null}

          <ScrollView style={styles.scroll}>
            {activities.map(activity => {
              const loaded = isActivityLoaded(activity, expenses);
              const on = !loaded && checked.has(activity.id);
              const ids = assigned(activity);
              const category = activityCategory(activity);
              return (
                <View key={activity.id} style={[styles.item, { borderTopColor: line }]}>
                  <TouchableOpacity
                    style={[styles.row, loaded && styles.loaded]}
                    onPress={() => toggle(activity.id)}
                    disabled={loaded}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on, disabled: loaded }}
                  >
                    <MaterialCommunityIcons name={loaded ? 'check-circle' : on ? 'checkbox-marked' : 'checkbox-blank-outline'} size={22} color={on ? EXPENSES_COLOR : muted} />
                    <View style={[styles.icon, { backgroundColor: categoryColor(category) }]}>
                      <MaterialCommunityIcons name={expenseIcon({ description: activity.title, category }, activities)} size={18} color="#1F1F1F" />
                    </View>
                    <View style={styles.flex}>
                      <Text style={[styles.body, { color: text }]}>{activity.title}</Text>
                      <Text numberOfLines={1} style={[styles.detail, { color: muted }]}>
                        {loaded
                          ? strings.alreadyLoaded
                          : ids.length > 0
                            ? ids.map(id => participants.find(p => p.id === id)!.name).join(', ')
                            : strings.unassigned}
                      </Text>
                    </View>
                  </TouchableOpacity>

                  {on && ids.length === 0 ? (
                    <View style={styles.chooser}>
                      <Text style={[styles.detail, { color: payers[activity.id] ? muted : theme.colors.error }]}>{strings.choosePayer}</Text>
                      <View style={styles.wrap}>
                        {people.map(person => {
                          const active = payers[activity.id] === person.id;
                          return (
                            <TouchableOpacity
                              key={person.id}
                              style={[styles.chip, { borderColor: active ? EXPENSES_COLOR : line, backgroundColor: active ? EXPENSES_COLOR + '22' : 'transparent' }]}
                              onPress={() => setPayers(prev => ({ ...prev, [activity.id]: person.id }))}
                              accessibilityRole="button"
                              accessibilityState={{ selected: active }}
                            >
                              <Text style={[styles.detail, { color: text }]}>{displayName(person)}</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity style={[styles.button, styles.buttonSide, { borderColor: theme.colors.outline }]} onPress={onClose} accessibilityRole="button">
              <Text style={[styles.bodyBold, { color: text }]}>{strings.cancel}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.button, styles.buttonMain, { backgroundColor: EXPENSES_COLOR, opacity: disabled ? 0.45 : 1 }]}
              onPress={() => onAdd(selected.map(activity => ({ activity, payerIds: payersOf(activity) })))}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityState={{ disabled }}
            >
              <Text style={[styles.bodyBold, { color: '#1F1F1F' }]}>
                {selected.length > 0 ? `${strings.addSelected} (${selected.length})` : strings.addSelected}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 420, maxHeight: '90%', borderRadius: 24, borderWidth: 1, padding: 18, gap: 12 },
  header: { gap: 4 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  item: { borderTopWidth: 1, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  loaded: { opacity: 0.5 },
  icon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  chooser: { gap: 6, paddingLeft: 32, paddingBottom: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, minHeight: 34, justifyContent: 'center' },
  footer: { flexDirection: 'row', gap: 10 },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderRadius: 24, minHeight: 48, paddingHorizontal: 8 },
  buttonSide: { flex: 1, borderWidth: 1 },
  buttonMain: { flex: 2 },
  title: { ...type.title },
  body: { ...type.body },
  bodyBold: { ...type.body, fontWeight: '700' },
  detail: { ...type.detail },
});
