/** Popups centrados de la pestaña Organización. Solo presentación: el estado vive en la pantalla. */
import React, { useState } from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, Modal, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useLanguage } from '../../../context/LanguageContext';
import { type } from '../../../design/typography';
import { ORGANIZATION_COLOR } from './ModernOrganizationView';
import { ModernDetailStrings } from './strings';
import { ActivityTemplate } from '../../../types';
import { ACTIVITY_ICONS, activityIcon } from '../../../constants/activityIcons';
import { displayName, matchesPerson } from '../../../utils/displayName';

interface DialogProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  closeLabel: string;
  /** Botón principal; sin él, el pie solo tiene el de cerrar */
  primary?: { label: string; disabled?: boolean; onPress: () => void };
  children: React.ReactNode;
}

const Dialog: React.FC<DialogProps> = ({ visible, title, onClose, closeLabel, primary, children }) => {
  const { theme } = useTheme();

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}>
          <Text numberOfLines={2} style={[styles.title, { color: theme.colors.onSurface }]}>{title}</Text>
          {children}
          <View style={styles.footer}>
            <TouchableOpacity style={[styles.button, styles.buttonSide, { borderColor: theme.colors.outline }]} onPress={onClose} accessibilityRole="button">
              <Text style={[styles.bodyBold, { color: theme.colors.onSurface }]}>{closeLabel}</Text>
            </TouchableOpacity>
            {primary ? (
              <TouchableOpacity
                style={[styles.button, styles.buttonMain, { backgroundColor: ORGANIZATION_COLOR, opacity: primary.disabled ? 0.45 : 1 }]}
                onPress={primary.onPress}
                disabled={primary.disabled}
                accessibilityRole="button"
                accessibilityState={{ disabled: !!primary.disabled }}
              >
                <Text style={[styles.bodyBold, { color: '#FFFFFF' }]}>{primary.label}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const Field: React.FC<React.ComponentProps<typeof TextInput> & { label?: string }> = ({ label, style, ...input }) => {
  const { theme } = useTheme();
  return (
    <View style={styles.field}>
      {label ? <Text style={[styles.label, { color: theme.colors.onSurfaceVariant }]}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={theme.colors.onSurfaceVariant}
        {...input}
        style={[styles.input, { color: theme.colors.onSurface, borderColor: theme.colors.outline }, style]}
      />
    </View>
  );
};

/** Ícono de la actividad: sigue al título hasta que se elige uno a mano. */
const IconPicker: React.FC<{
  strings: ModernDetailStrings;
  title: string;
  icon: string;
  onIcon: (icon: string) => void;
}> = ({ strings, title, icon, onIcon }) => {
  const { theme } = useTheme();
  const [open, setOpen] = useState(false);
  const muted = theme.colors.onSurfaceVariant;
  const current = activityIcon({ icon, title });

  const choose = (value: string) => {
    onIcon(value);
    setOpen(false);
  };

  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: muted }]}>{strings.icon}</Text>
      <TouchableOpacity
        style={[styles.iconField, { borderColor: theme.colors.outline }]}
        onPress={() => setOpen(value => !value)}
        accessibilityRole="button"
        accessibilityLabel={strings.chooseIcon}
        accessibilityState={{ expanded: open }}
      >
        <View style={[styles.iconPreview, { backgroundColor: ORGANIZATION_COLOR + '22' }]}>
          <MaterialCommunityIcons name={current} size={22} color={ORGANIZATION_COLOR} />
        </View>
        <Text style={[styles.body, { color: theme.colors.onSurface, flex: 1 }]}>
          {icon ? strings.chooseIcon : strings.autoIcon}
        </Text>
        <MaterialCommunityIcons name={open ? 'chevron-up' : 'chevron-down'} size={22} color={muted} />
      </TouchableOpacity>
      {open ? (
        <ScrollView nestedScrollEnabled style={styles.iconScroll} contentContainerStyle={styles.iconGrid} keyboardShouldPersistTaps="handled">
          <TouchableOpacity
            style={[styles.autoChip, { borderColor: icon ? theme.colors.outline : ORGANIZATION_COLOR, backgroundColor: icon ? 'transparent' : ORGANIZATION_COLOR + '22' }]}
            onPress={() => choose('')}
            accessibilityRole="button"
            accessibilityState={{ selected: !icon }}
          >
            <MaterialCommunityIcons name="auto-fix" size={18} color={ORGANIZATION_COLOR} />
            <Text style={[styles.detail, { color: theme.colors.onSurface }]}>{strings.autoIcon}</Text>
          </TouchableOpacity>
          {ACTIVITY_ICONS.map(name => {
            const selected = icon === name;
            return (
              <TouchableOpacity
                key={name}
                style={[styles.iconOption, selected && { backgroundColor: ORGANIZATION_COLOR }]}
                onPress={() => choose(name)}
                accessibilityRole="button"
                accessibilityLabel={name}
                accessibilityState={{ selected }}
              >
                <MaterialCommunityIcons name={name} size={22} color={selected ? '#FFFFFF' : muted} />
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );
};

interface Props {
  strings: ModernDetailStrings;

  form: {
    visible: boolean;
    editing: boolean;
    title: string;
    description: string;
    icon: string;
    saving: boolean;
    onIcon: (value: string) => void;
    onTitle: (value: string) => void;
    onDescription: (value: string) => void;
    onSave: () => void;
    onDelete: () => void;
    onClose: () => void;
  };
  assign: {
    visible: boolean;
    title: string;
    description?: string;
    people: { id: string; name: string }[];
    selected: Set<string>;
    disabled: boolean;
    saving: boolean;
    onToggle: (id: string) => void;
    onSave: () => void;
    onClose: () => void;
  };
  templates: {
    visible: boolean;
    items: ActivityTemplate[];
    applying: boolean;
    canSaveCurrent: boolean;
    onApply: (tasks: string[]) => void;
    onNew: () => void;
    onEdit: (template: ActivityTemplate) => void;
    onDelete: (template: ActivityTemplate) => void;
    onSaveCurrent: () => void;
    onClose: () => void;
  };
  editor: {
    visible: boolean;
    editing: boolean;
    name: string;
    tasks: string[];
    newTask: string;
    saving: boolean;
    onName: (value: string) => void;
    onNewTask: (value: string) => void;
    onAddTask: () => void;
    onRemoveTask: (index: number) => void;
    onSave: () => void;
    onClose: () => void;
  };
  saveAs: {
    visible: boolean;
    name: string;
    onName: (value: string) => void;
    onSave: () => void;
    onClose: () => void;
  };
}

export const ActivityDialogs: React.FC<Props> = ({ strings, form, assign, templates, editor, saveAs }) => {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const muted = theme.colors.onSurfaceVariant;
  const text = theme.colors.onSurface;
  const ruled = { borderTopColor: theme.colors.outlineVariant };

  const iconButton = (icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'], color: string, label: string, onPress: () => void) => (
    <TouchableOpacity style={styles.iconButton} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <MaterialCommunityIcons name={icon} size={22} color={color} />
    </TouchableOpacity>
  );

  const linkRow = (icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'], color: string, label: string, onPress: () => void) => (
    <TouchableOpacity style={styles.linkRow} onPress={onPress} accessibilityRole="button">
      <MaterialCommunityIcons name={icon} size={20} color={color} />
      <Text style={[styles.bodyBold, { color }]}>{label}</Text>
    </TouchableOpacity>
  );

  const editorIncomplete = !editor.name.trim() || editor.tasks.length === 0;

  return (
    <>
      {/* Crear o editar actividad */}
      <Dialog
        visible={form.visible}
        title={form.editing ? t('organization.editActivity') : t('organization.addActivity')}
        closeLabel={t('common.cancel')}
        onClose={form.onClose}
        primary={{ label: t('common.save'), disabled: !form.title.trim() || form.saving, onPress: form.onSave }}
      >
        {/* Con el teclado abierto no entra todo: se desplaza en vez de tapar el comentario */}
        <ScrollView style={styles.formScroll} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <Field label={t('organization.activityTitleLabel')} value={form.title} onChangeText={form.onTitle} placeholder={t('organization.activityTitlePlaceholder')} autoFocus />
          <Field
            label={t('organization.activityDescLabel')}
            value={form.description}
            onChangeText={form.onDescription}
            placeholder={t('organization.activityDescPlaceholder')}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            style={styles.textArea}
          />
          {form.visible ? <IconPicker strings={strings} title={form.title} icon={form.icon} onIcon={form.onIcon} /> : null}
          {form.editing ? linkRow('trash-can-outline', theme.colors.error, t('organization.deleteActivity'), form.onDelete) : null}
        </ScrollView>
      </Dialog>

      {/* Asignar participantes */}
      <Dialog
        visible={assign.visible}
        title={assign.title}
        closeLabel={t('common.cancel')}
        onClose={assign.onClose}
        primary={{ label: t('common.save'), disabled: assign.saving, onPress: assign.onSave }}
      >
        {assign.description ? <Text style={[styles.detail, { color: muted }]}>{assign.description}</Text> : null}
        <Text style={[styles.label, { color: muted }]}>{t('organization.assignTo')}</Text>
        <ScrollView style={styles.list}>
          {assign.people.length === 0 ? (
            <Text style={[styles.detail, { color: muted }]}>{strings.noParticipants}</Text>
          ) : assign.people.map(person => {
            const selected = assign.selected.has(person.id);
            return (
              <TouchableOpacity
                key={person.id}
                style={[styles.listRow, selected && { backgroundColor: ORGANIZATION_COLOR + '14' }]}
                onPress={() => assign.onToggle(person.id)}
                disabled={assign.disabled}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected }}
              >
                <MaterialCommunityIcons
                  name={selected ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
                  size={24}
                  color={selected ? ORGANIZATION_COLOR : muted}
                />
                <Text style={[styles.body, { color: text, flex: 1 }]}>{displayName(person)}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </Dialog>

      {/* Plantillas */}
      <Dialog visible={templates.visible} title={t('organization.templatesTitle')} closeLabel={t('common.close')} onClose={templates.onClose}>
        <Text style={[styles.detail, { color: muted }]}>{strings.templateHint}</Text>
        <ScrollView style={styles.list}>
          {templates.items.length === 0 ? (
            <Text style={[styles.body, styles.emptyList, { color: muted }]}>{t('organization.noCustomTemplates')}</Text>
          ) : templates.items.map(template => (
            <View key={template.id} style={[styles.templateRow, ruled]}>
              <TouchableOpacity style={styles.templateMain} disabled={templates.applying} onPress={() => templates.onApply(template.tasks)} accessibilityRole="button">
                <Text style={[styles.bodyBold, { color: text }]}>{template.name}</Text>
                <Text numberOfLines={1} style={[styles.detail, { color: muted }]}>{template.tasks.join(' · ')}</Text>
              </TouchableOpacity>
              {iconButton('pencil-outline', ORGANIZATION_COLOR, t('organization.editTemplate'), () => templates.onEdit(template))}
              {iconButton('trash-can-outline', theme.colors.error, t('common.delete'), () => templates.onDelete(template))}
            </View>
          ))}
        </ScrollView>
        {linkRow('plus-circle-outline', ORGANIZATION_COLOR, t('organization.newTemplate'), templates.onNew)}
        {templates.canSaveCurrent ? linkRow('content-save-outline', ORGANIZATION_COLOR, t('organization.saveCurrentAsTemplate'), templates.onSaveCurrent) : null}
      </Dialog>

      {/* Editor de plantilla */}
      <Dialog
        visible={editor.visible}
        title={editor.editing ? t('organization.editTemplate') : t('organization.newTemplate')}
        closeLabel={t('common.cancel')}
        onClose={editor.onClose}
        primary={{ label: t('common.save'), disabled: editorIncomplete || editor.saving, onPress: editor.onSave }}
      >
        <Field label={t('organization.templateNameLabel')} value={editor.name} onChangeText={editor.onName} placeholder={t('organization.templateNamePlaceholder')} />
        <Text style={[styles.label, { color: muted }]}>{t('organization.templateTasksLabel')}</Text>
        <ScrollView style={styles.tasks}>
          {editor.tasks.map((task, index) => (
            <View key={`${task}-${index}`} style={[styles.templateRow, ruled]}>
              <Text style={[styles.body, styles.templateMain, { color: text }]}>{task}</Text>
              {iconButton('close-circle-outline', theme.colors.error, strings.remove, () => editor.onRemoveTask(index))}
            </View>
          ))}
        </ScrollView>
        <View style={styles.addRow}>
          <View style={{ flex: 1 }}>
            <Field value={editor.newTask} onChangeText={editor.onNewTask} placeholder={t('organization.templateTaskPlaceholder')} onSubmitEditing={editor.onAddTask} />
          </View>
          {iconButton('plus-circle', ORGANIZATION_COLOR, t('add'), editor.onAddTask)}
        </View>
      </Dialog>

      {/* Guardar las actividades actuales como plantilla */}
      <Dialog
        visible={saveAs.visible}
        title={t('organization.saveTemplateTitle')}
        closeLabel={t('common.cancel')}
        onClose={saveAs.onClose}
        primary={{ label: t('common.save'), disabled: !saveAs.name.trim(), onPress: saveAs.onSave }}
      >
        <Field label={t('organization.templateNameLabel')} value={saveAs.name} onChangeText={saveAs.onName} placeholder={t('organization.templateNamePlaceholder')} autoFocus />
      </Dialog>
    </>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 380, maxHeight: '100%', borderRadius: 20, borderWidth: 1, padding: 16, gap: 10 },
  title: { ...type.title },
  formScroll: { flexGrow: 0, flexShrink: 1 },
  form: { gap: 10 },
  field: { gap: 4 },
  label: { ...type.section },
  input: { ...type.body, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, minHeight: 48 },
  textArea: { minHeight: 84 },
  iconField: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12, paddingHorizontal: 8, minHeight: 48 },
  iconPreview: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  iconScroll: { maxHeight: 148, flexGrow: 0 },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 4 },
  iconOption: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  autoChip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, paddingHorizontal: 12, borderRadius: 22, borderWidth: 1 },
  list: { maxHeight: 300, flexGrow: 0 },
  tasks: { maxHeight: 180, flexGrow: 0 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, minHeight: 48, borderRadius: 12 },
  emptyList: { paddingVertical: 8 },
  templateRow: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, minHeight: 52 },
  templateMain: { flex: 1, paddingVertical: 8 },
  iconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  footer: { flexDirection: 'row', gap: 10, marginTop: 6 },
  button: { alignItems: 'center', justifyContent: 'center', borderRadius: 24, minHeight: 48 },
  buttonSide: { flex: 1, borderWidth: 1 },
  buttonMain: { flex: 2 },
  body: { ...type.body },
  bodyBold: { ...type.body, fontWeight: '700' },
  detail: { ...type.detail },
});
