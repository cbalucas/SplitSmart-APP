import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useLanguage } from '../../../context/LanguageContext';
import { type } from '../../../design/typography';
import { EventMenu } from '../../Home/modern/EventMenu';
import { ModernDetailStrings } from './strings';
import { Activity } from '../../../types';
import { activityIcon } from '../../../constants/activityIcons';

export const ORGANIZATION_COLOR = '#FF6F00';

interface Props {
  strings: ModernDetailStrings;
  barRef: React.RefObject<View | null>;
  listRef: React.RefObject<View | null>;
  activities: Activity[];
  editable: boolean;
  nameOf: (participantId: string) => string | undefined;

  selectMode: boolean;
  selectedIds: Set<string>;
  onStartSelect: (activityId?: string) => void;
  onCancelSelect: () => void;
  onToggleSelect: (activityId: string) => void;
  onToggleAll: () => void;
  onDeleteSelected: () => void;

  onAdd: () => void;
  onTemplates: () => void;
  onAssign: (activity: Activity) => void;
  onEdit: (activity: Activity) => void;
  onDelete: (activity: Activity) => void;
}

export const ModernOrganizationView: React.FC<Props> = props => {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const { strings, activities, editable, selectMode, selectedIds } = props;
  const [menuActivity, setMenuActivity] = useState<Activity | null>(null);
  const muted = theme.colors.onSurfaceVariant;
  const text = theme.colors.onSurface;
  const card = { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant };
  const allSelected = activities.length > 0 && activities.every(a => selectedIds.has(a.id));

  const namesOf = (activity: Activity) =>
    (activity.assignedParticipantIds || []).map(id => props.nameOf(id) || '?');

  // Primero se cierra el menú y después se abre el popup o el aviso
  const fromMenu = (action: (activity: Activity) => void) => {
    const activity = menuActivity;
    if (activity) setTimeout(() => action(activity), 250);
  };

  return (
    <View style={styles.container}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <View ref={props.listRef} collapsable={false}>
          {selectMode ? (
            <TouchableOpacity
              style={[styles.card, styles.selectAll, card]}
              onPress={props.onToggleAll}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: allSelected }}
            >
              <MaterialCommunityIcons
                name={allSelected ? 'checkbox-marked-circle' : selectedIds.size > 0 ? 'minus-circle-outline' : 'checkbox-blank-circle-outline'}
                size={24}
                color={ORGANIZATION_COLOR}
              />
              <Text style={[styles.bodyBold, { color: text }]}>
                {selectedIds.size > 0 ? t('organization.selectedCount', { count: selectedIds.size }) : t('organization.selectAll')}
              </Text>
            </TouchableOpacity>
          ) : activities.length > 0 ? (
            <View style={styles.caption}>
              <Text style={[styles.section, { color: muted }]}>
                {t('organization.title')} · {activities.length}
              </Text>
              {editable ? <Text style={[styles.detail, { color: muted }]}>{strings.activityHint}</Text> : null}
            </View>
          ) : null}

          {activities.length === 0 ? (
            <View style={[styles.card, styles.empty, card]}>
              <View style={[styles.emptyIcon, { backgroundColor: ORGANIZATION_COLOR + '22' }]}>
                <MaterialCommunityIcons name="clipboard-list-outline" size={28} color={ORGANIZATION_COLOR} />
              </View>
              <Text style={[styles.body, styles.centered, { color: text }]}>{editable ? t('organization.empty') : strings.noActivities}</Text>
              <Text style={[styles.detail, styles.centered, { color: muted }]}>{t('organization.subtitle')}</Text>
            </View>
          ) : activities.map(activity => {
            const selected = selectedIds.has(activity.id);
            const names = namesOf(activity);
            return (
              <TouchableOpacity
                key={activity.id}
                style={[styles.card, styles.item, card, selectMode && selected && { borderColor: ORGANIZATION_COLOR }]}
                activeOpacity={editable ? 0.7 : 1}
                onPress={() => {
                  if (!editable) return;
                  if (selectMode) props.onToggleSelect(activity.id);
                  else props.onAssign(activity);
                }}
                onLongPress={() => { if (editable && !selectMode) props.onStartSelect(activity.id); }}
                accessibilityRole={selectMode ? 'checkbox' : 'button'}
                accessibilityState={selectMode ? { checked: selected } : undefined}
              >
                {selectMode ? (
                  <MaterialCommunityIcons
                    name={selected ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
                    size={24}
                    color={selected ? ORGANIZATION_COLOR : muted}
                  />
                ) : null}
                <View style={[styles.itemIcon, { backgroundColor: ORGANIZATION_COLOR + '22' }]}>
                  <MaterialCommunityIcons name={activityIcon(activity)} size={22} color={ORGANIZATION_COLOR} />
                </View>
                <View style={styles.itemText}>
                  <Text style={[styles.bodyBold, { color: text }]}>{activity.title}</Text>
                  {activity.description ? (
                    <Text numberOfLines={2} style={[styles.detail, { color: muted }]}>{activity.description}</Text>
                  ) : null}
                  <View style={styles.chips}>
                    {names.length === 0 ? (
                      <View style={[styles.chip, styles.chipEmpty, { borderColor: theme.colors.outline }]}>
                        <MaterialCommunityIcons name="account-question-outline" size={14} color={muted} />
                        <Text style={[styles.detail, { color: muted }]}>{t('organization.unassigned')}</Text>
                      </View>
                    ) : names.map((name, index) => (
                      <View key={`${name}_${index}`} style={[styles.chip, { backgroundColor: ORGANIZATION_COLOR + '1F' }]}>
                        <MaterialCommunityIcons name="account" size={14} color={ORGANIZATION_COLOR} />
                        <Text style={[styles.detail, { color: text }]}>{name}</Text>
                      </View>
                    ))}
                  </View>
                </View>
                {editable && !selectMode ? (
                  <TouchableOpacity
                    onPress={() => setMenuActivity(activity)}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    accessibilityRole="button"
                    accessibilityLabel={strings.options}
                  >
                    <MaterialCommunityIcons name="dots-vertical" size={22} color={muted} />
                  </TouchableOpacity>
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      {editable ? (
        <View ref={props.barRef} collapsable={false} style={styles.bar}>
          {selectMode ? (
            <>
              <TouchableOpacity style={[styles.button, styles.buttonSide, { borderColor: theme.colors.outline }]} onPress={props.onCancelSelect} accessibilityRole="button">
                <Text style={[styles.bodyBold, { color: text }]}>{strings.cancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.button, styles.buttonMain, { backgroundColor: theme.colors.error, opacity: selectedIds.size === 0 ? 0.45 : 1 }]}
                onPress={props.onDeleteSelected}
                disabled={selectedIds.size === 0}
                accessibilityRole="button"
                accessibilityState={{ disabled: selectedIds.size === 0 }}
              >
                <MaterialCommunityIcons name="trash-can-outline" size={20} color="#FFFFFF" />
                <Text style={[styles.bodyBold, { color: '#FFFFFF' }]}>{t('common.delete')}</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <TouchableOpacity style={[styles.button, styles.buttonSide, { borderColor: theme.colors.outline }]} onPress={props.onTemplates} accessibilityRole="button">
                <MaterialCommunityIcons name="clipboard-text-multiple-outline" size={20} color={ORGANIZATION_COLOR} />
                <Text style={[styles.bodyBold, { color: text }]}>{t('organization.templatesTitle')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.button, styles.buttonMain, { backgroundColor: ORGANIZATION_COLOR }]} onPress={props.onAdd} accessibilityRole="button">
                <MaterialCommunityIcons name="plus" size={20} color="#FFFFFF" />
                <Text numberOfLines={1} style={[styles.bodyBold, { color: '#FFFFFF' }]}>{t('organization.addActivity')}</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      ) : null}

      <EventMenu
        visible={menuActivity !== null}
        title={menuActivity?.title ?? ''}
        subtitle={menuActivity ? namesOf(menuActivity).join(', ') || t('organization.unassigned') : ''}
        closeLabel={strings.cancel}
        actions={[
          { icon: 'account-multiple-plus-outline', color: '#2196F3', label: strings.assign, onPress: () => fromMenu(props.onAssign) },
          { icon: 'pencil-outline', color: ORGANIZATION_COLOR, label: t('organization.editActivity'), onPress: () => fromMenu(props.onEdit) },
          { icon: 'checkbox-multiple-marked-outline', color: '#7E57C2', label: strings.selectSeveral, onPress: () => menuActivity && props.onStartSelect(menuActivity.id) },
          { icon: 'trash-can-outline', color: theme.colors.error, label: t('organization.deleteActivity'), onPress: () => fromMenu(props.onDelete) },
        ]}
        onClose={() => setMenuActivity(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flex: 1 },
  content: { paddingTop: 8, paddingBottom: 12 },
  caption: { marginHorizontal: 20, marginBottom: 8, gap: 2 },
  card: { marginHorizontal: 16, marginBottom: 10, borderRadius: 16, borderWidth: 1 },
  selectAll: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 52 },
  empty: { alignItems: 'center', gap: 8, padding: 24 },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  centered: { textAlign: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  itemIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  itemText: { flex: 1, gap: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12 },
  chipEmpty: { borderWidth: 1, borderStyle: 'dashed' },
  bar: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 8 },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 24, minHeight: 48, paddingHorizontal: 8 },
  buttonSide: { flex: 1, borderWidth: 1 },
  buttonMain: { flex: 1.5 },
  section: { ...type.section },
  body: { ...type.body },
  bodyBold: { ...type.body, fontWeight: '700' },
  detail: { ...type.detail },
});
