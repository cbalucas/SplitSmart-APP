import React, { useEffect, useState } from 'react';
import {
  Modal, View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, StyleSheet,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';

/**
 * Se muestra cuando entra un Google que no coincide con ninguna cuenta local y hay cuentas
 * locales para vincular: elegir con cuál, confirmar su contraseña y se unifican.
 */
export default function LinkLocalAccountModal() {
  const { pendingGoogleLink, confirmGoogleLink, skipGoogleLink, cancelGoogleLink } = useAuth();
  const { t } = useLanguage();
  const { theme } = useTheme();
  const c = theme.colors;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Al abrirse: si hay una sola cuenta, ya viene elegida.
  useEffect(() => {
    if (pendingGoogleLink) {
      setSelectedId(pendingGoogleLink.candidates.length === 1 ? pendingGoogleLink.candidates[0].id : null);
      setPassword('');
      setError(null);
      setBusy(false);
    }
  }, [pendingGoogleLink]);

  if (!pendingGoogleLink) return null;

  const selected = pendingGoogleLink.candidates.find((u) => u.id === selectedId) || null;

  const handleConfirm = async () => {
    if (!selected || busy) return;
    setBusy(true);
    setError(null);
    const result = await confirmGoogleLink(selected.id, password);
    // 'ok': el modal se cierra solo porque pendingGoogleLink pasa a null.
    if (result === 'bad_password') setError(t('link.badPassword'));
    else if (result === 'locked') setError(t('link.locked'));
    else if (result === 'error') setError(t('link.error'));
    setBusy(false);
  };

  const handleSkip = async () => {
    if (busy) return;
    setBusy(true);
    await skipGoogleLink();
  };

  const handleCancel = async () => {
    if (busy) return;
    await cancelGoogleLink();
  };

  const canConfirm = !!selected && (!selected.hasPassword || password.length > 0) && !busy;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={handleCancel}>
      <View style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: c.surface }]}>
          <ScrollView keyboardShouldPersistTaps="handled">
            <Text style={[styles.title, { color: c.onSurface }]}>{t('link.title')}</Text>
            <Text style={[styles.message, { color: c.onSurfaceVariant }]}>
              {t('link.message', { email: pendingGoogleLink.email })}
            </Text>

            <Text style={[styles.label, { color: c.onSurface }]}>{t('link.pick')}</Text>
            {pendingGoogleLink.candidates.map((u) => {
              const active = u.id === selectedId;
              return (
                <TouchableOpacity
                  key={u.id}
                  onPress={() => { setSelectedId(u.id); setPassword(''); setError(null); }}
                  style={[
                    styles.option,
                    { borderColor: active ? c.primary : c.outline, backgroundColor: active ? c.primaryContainer : c.surfaceVariant },
                  ]}
                  activeOpacity={0.7}
                >
                  <MaterialCommunityIcons
                    name={active ? 'radiobox-marked' : 'radiobox-blank'}
                    size={22}
                    color={active ? c.primary : c.onSurfaceVariant}
                  />
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={[styles.optionName, { color: c.onSurface }]} numberOfLines={1}>{u.name || u.username}</Text>
                    <Text style={[styles.optionUser, { color: c.onSurfaceVariant }]} numberOfLines={1}>@{u.username}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}

            {selected?.hasPassword && (
              <>
                <Text style={[styles.label, { color: c.onSurface }]}>{t('link.password')}</Text>
                <TextInput
                  value={password}
                  onChangeText={(v) => { setPassword(v); setError(null); }}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="••••••"
                  placeholderTextColor={c.placeholder}
                  style={[styles.input, { color: c.onSurface, borderColor: error ? c.error : c.outline, backgroundColor: c.surfaceVariant }]}
                  onSubmitEditing={handleConfirm}
                />
              </>
            )}

            {!!error && <Text style={[styles.error, { color: c.error }]}>{error}</Text>}

            <TouchableOpacity
              onPress={handleConfirm}
              disabled={!canConfirm}
              style={[styles.primaryBtn, { backgroundColor: canConfirm ? c.primary : c.disabled }]}
              activeOpacity={0.8}
            >
              {busy ? <ActivityIndicator color={c.onPrimary} /> : <Text style={[styles.primaryText, { color: c.onPrimary }]}>{t('link.confirm')}</Text>}
            </TouchableOpacity>
            <TouchableOpacity onPress={handleSkip} disabled={busy} style={styles.secondaryBtn} activeOpacity={0.7}>
              <Text style={[styles.secondaryText, { color: c.primary }]}>{t('link.skip')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleCancel} disabled={busy} style={styles.secondaryBtn} activeOpacity={0.7}>
              <Text style={[styles.secondaryText, { color: c.onSurfaceVariant }]}>{t('link.cancel')}</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 20 },
  card: { borderRadius: 16, padding: 20, maxHeight: '90%' },
  title: { fontSize: 18, fontWeight: '700', marginBottom: 8 },
  message: { fontSize: 14, lineHeight: 20, marginBottom: 14 },
  label: { fontSize: 13, fontWeight: '600', marginTop: 8, marginBottom: 6 },
  option: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 6 },
  optionName: { fontSize: 15, fontWeight: '600' },
  optionUser: { fontSize: 12 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  error: { fontSize: 13, marginTop: 8 },
  primaryBtn: { marginTop: 16, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  primaryText: { fontSize: 15, fontWeight: '700' },
  secondaryBtn: { paddingVertical: 10, alignItems: 'center', marginTop: 2 },
  secondaryText: { fontSize: 14, fontWeight: '600' },
});
