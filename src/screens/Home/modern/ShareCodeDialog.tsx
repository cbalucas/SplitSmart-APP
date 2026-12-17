import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Clipboard } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useLanguage } from '../../../context/LanguageContext';
import { PopupDialog } from '../../../components/modern/PopupDialog';
import { type } from '../../../design/typography';
import QRCodeView from '../../../components/QRCodeView';
import type { EventShareCodes, ShareCode } from '../../../utils/shareCodes';
import { modernStrings } from './strings';

interface Props {
  visible: boolean;
  eventName: string;
  codes?: EventShareCodes;
  onClose: () => void;
  onStopSharing: (roles: ShareCode['role'][]) => Promise<void>;
}

/** Códigos ya generados de un evento, para copiarlos sin volver a entrar a compartir. */
export const ShareCodeDialog: React.FC<Props> = ({ visible, eventName, codes, onClose, onStopSharing }) => {
  const { theme } = useTheme();
  const { language } = useLanguage();
  const s = modernStrings[language] ?? modernStrings.es;
  const [copied, setCopied] = useState('');
  // Un QR por vez: con los dos a la vista se puede escanear el permiso equivocado
  const [picked, setPicked] = useState<ShareCode['role']>('viewer');
  const current = codes?.[picked] ?? codes?.viewer ?? codes?.editor;
  // Con dos códigos se marca cuál anular; con uno solo, es ese
  const generated = [codes?.viewer, codes?.editor].filter(Boolean) as ShareCode[];
  const [checked, setChecked] = useState<ShareCode['role'][]>([]);
  const toStop = generated.length === 1 ? [generated[0].role] : checked;
  const toggle = (role: ShareCode['role']) =>
    setChecked(list => (list.includes(role) ? list.filter(r => r !== role) : [...list, role]));
  // Dejar de compartir pide confirmación en el mismo popup
  const [step, setStep] = useState<'codes' | 'confirm' | 'working' | 'error'>('codes');

  const copy = (key: string, value: string) => {
    Clipboard.setString(value);
    setCopied(key);
  };

  const close = () => {
    if (step === 'working') return;
    setCopied('');
    setStep('codes');
    setPicked('viewer');
    setChecked([]);
    onClose();
  };

  const stop = async () => {
    setStep('working');
    try {
      await onStopSharing(toStop);
      setStep('codes');
      setCopied('');
      setChecked([]);
      onClose();
    } catch (err: any) {
      console.warn('⚠️ No se pudo dejar de compartir:', err?.message);
      setStep('error');
    }
  };

  const button = (key: string, label: string, value: string) => (
    <TouchableOpacity style={[styles.button, { borderColor: theme.colors.outline }]} onPress={() => copy(key, value)} accessibilityRole="button">
      <MaterialCommunityIcons name={copied === key ? 'check' : 'content-copy'} size={16} color={theme.colors.primary} />
      <Text style={[styles.buttonText, { color: theme.colors.primary }]}>{copied === key ? s.copied : label}</Text>
    </TouchableOpacity>
  );

  const tabs = () => (
    <View style={styles.row}>
      {generated.map(item => {
        const active = item.role === current?.role;
        const tint = active ? theme.colors.onPrimary : theme.colors.onSurface;
        return (
          <TouchableOpacity
            key={item.role}
            style={[styles.tab, { borderColor: active ? theme.colors.primary : theme.colors.outline, backgroundColor: active ? theme.colors.primary : 'transparent' }]}
            onPress={() => setPicked(item.role)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <MaterialCommunityIcons name={item.role === 'editor' ? 'pencil-outline' : 'eye-outline'} size={16} color={tint} />
            <Text style={[styles.buttonText, { color: tint }]}>{item.role === 'editor' ? s.canEdit : s.canView}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  const block = (item: ShareCode) => (
    <View style={styles.block}>
      {/* Fondo blanco fijo: en modo oscuro la cámara no lo lee */}
      <View style={styles.qrFrame}>
        <QRCodeView value={`splitsmart://join?share=${item.shareId}`} size={180} color="#1A1A1A" backgroundColor="#FFFFFF" />
      </View>
      <Text selectable style={[styles.code, { color: theme.colors.onSurface }]}>{item.shortCode}</Text>
      {item.expiresAt ? (
        <Text style={[styles.label, { color: theme.colors.onSurfaceVariant }]}>{s.expires} {new Date(item.expiresAt).toLocaleDateString('es-AR')}</Text>
      ) : null}
      <View style={styles.row}>
        {button(`${item.role}-code`, s.copyCode, item.shortCode)}
        {button(`${item.role}-link`, s.copyLink, `splitsmart://join?share=${item.shareId}`)}
      </View>
    </View>
  );

  return (
    <PopupDialog
      visible={visible}
      title={step === 'codes' ? s.shareCode : s.stopSharing}
      icon={step === 'codes' ? 'qrcode' : 'link-off'}
      color={step === 'codes' ? undefined : theme.colors.error}
      onClose={close}
      confirm={step === 'codes' ? undefined : { label: s.stopSharing, onPress: stop, disabled: step === 'working' || toStop.length === 0, danger: true }}
    >
      <Text style={[styles.label, { color: theme.colors.onSurfaceVariant }]}>{eventName}</Text>
      {step === 'codes' ? (
        <>
          {tabs()}
          {current ? block(current) : null}
          <TouchableOpacity style={styles.stop} onPress={() => setStep('confirm')} accessibilityRole="button">
            <MaterialCommunityIcons name="link-off" size={16} color={theme.colors.error} />
            <Text style={[styles.buttonText, { color: theme.colors.error }]}>{s.stopSharing}</Text>
          </TouchableOpacity>
        </>
      ) : (
        <>
          {generated.length > 1
            ? generated.map(item => {
                const on = checked.includes(item.role);
                return (
                  <TouchableOpacity
                    key={item.role}
                    style={[styles.check, { borderColor: on ? theme.colors.error : theme.colors.outlineVariant }]}
                    onPress={() => toggle(item.role)}
                    disabled={step === 'working'}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                  >
                    <MaterialCommunityIcons name={on ? 'checkbox-marked' : 'checkbox-blank-outline'} size={22} color={on ? theme.colors.error : theme.colors.onSurfaceVariant} />
                    <Text style={[styles.checkText, { color: theme.colors.onSurface }]}>{item.role === 'editor' ? s.canEdit : s.canView}</Text>
                    <Text style={[styles.label, { color: theme.colors.onSurfaceVariant }]}>{item.shortCode}</Text>
                  </TouchableOpacity>
                );
              })
            : null}
          <Text style={[styles.label, { color: theme.colors.onSurface }]}>{step === 'error' ? s.stopError : s.stopWarning}</Text>
        </>
      )}
    </PopupDialog>
  );
};

const styles = StyleSheet.create({
  block: { alignItems: 'center', gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  tab: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12, padding: 12 },
  checkText: { ...type.body, flex: 1, fontWeight: '700' },
  qrFrame: { backgroundColor: '#FFFFFF', padding: 12, borderRadius: 12 },
  label: { ...type.detail, textAlign: 'center' },
  code: { ...type.title, letterSpacing: 3 },
  button: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7 },
  buttonText: { ...type.detail, fontWeight: '700' },
  stop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8 },
});
