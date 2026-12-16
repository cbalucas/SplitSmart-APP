import React from 'react';
import { View, Text, ScrollView, Image, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '../../../context/ThemeContext';
import { useLanguage } from '../../../context/LanguageContext';
import { Input } from '../../../components';
import { type } from '../../../design/typography';
import type { loginLanguage } from '../language';
import { ActionButton, LinkText } from './parts';
import { modernStrings } from './strings';

/** Solo presentación: el ingreso lo resuelve la pantalla clásica. */
interface Props {
  labels: typeof loginLanguage['es'];
  /** Última cuenta usada; null muestra el campo de usuario */
  user: { name: string; username: string; avatar: string | null; skipPassword: boolean } | null;
  credential: string;
  password: string;
  onCredential: (value: string) => void;
  onPassword: (value: string) => void;
  credentialError?: string;
  lockSeconds: number;
  loading: boolean;
  googleLoading: boolean;
  onLogin: () => void;
  onGoogle: () => void;
  /** Solo si la cuenta tiene la huella habilitada */
  onBiometric?: () => void;
  onChangeUser: () => void;
  onSignUp: () => void;
  onForgot: () => void;
  onDemo: () => void;
}

export const ModernLoginView: React.FC<Props> = (props) => {
  const { theme } = useTheme();
  const { language } = useLanguage();
  const s = modernStrings[language] ?? modernStrings.es;
  const { labels, user, lockSeconds } = props;
  const locked = lockSeconds > 0;

  return (
    <ScrollView style={styles.flex} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={styles.column}>
        <Image source={require('../../../../assets/splitsmart/adaptive-icon.png')} style={styles.logo} resizeMode="contain" />

        {user ? (
          <View style={styles.user}>
            {/* Tocar el avatar es lo mismo que "Iniciar sesión" */}
            <TouchableOpacity
              onPress={props.onLogin}
              disabled={props.loading || locked}
              accessibilityRole="button"
              accessibilityLabel={labels.form.loginButton}
            >
              {user.avatar ? (
                <Image source={{ uri: user.avatar }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatar, { backgroundColor: theme.colors.primary }]}>
                  <Text style={[styles.initial, { color: theme.colors.onPrimary }]}>{user.name.charAt(0).toUpperCase()}</Text>
                </View>
              )}
            </TouchableOpacity>
            <Text style={[styles.detail, { color: theme.colors.onSurfaceVariant }]}>{labels.form.welcomeBack}</Text>
            <Text numberOfLines={1} style={[styles.name, { color: theme.colors.onSurface }]}>{user.name}</Text>
            <Text style={[styles.detail, { color: theme.colors.onSurfaceVariant }]}>@{user.username}</Text>
            <LinkText label={labels.links.changeUser} onPress={props.onChangeUser} />
          </View>
        ) : (
          <Input
            label={labels.form.credentialLabel}
            required
            value={props.credential}
            onChangeText={props.onCredential}
            placeholder={labels.form.credentialPlaceholder}
            autoCapitalize="none"
            autoCorrect={false}
            error={props.credentialError}
            icon="account-circle-outline"
          />
        )}

        {!user?.skipPassword ? (
          <View style={styles.password}>
            <Input
              label={labels.form.passwordLabel}
              type="password"
              value={props.password}
              onChangeText={props.onPassword}
              placeholder={labels.form.passwordPlaceholder}
              icon="lock-outline"
              returnKeyType="go"
              onSubmitEditing={props.onLogin}
            />
            <LinkText label={labels.links.forgotPassword} onPress={props.onForgot} align="flex-end" />
          </View>
        ) : null}

        {locked ? (
          <Text style={[styles.locked, { color: theme.colors.error }]}>
            {labels.errors.tooManyAttempts.replace('{seconds}', String(lockSeconds))}
          </Text>
        ) : null}

        <ActionButton
          primary
          label={props.loading ? labels.form.loginButtonLoading : locked ? `${labels.form.loginButton} (${lockSeconds}s)` : labels.form.loginButton}
          onPress={props.onLogin}
          loading={props.loading}
          disabled={locked}
        />
        {props.onBiometric ? (
          <ActionButton icon="fingerprint" label={labels.form.biometricButton} onPress={props.onBiometric} disabled={props.loading} />
        ) : null}

        <View style={styles.separator}>
          <View style={[styles.line, { backgroundColor: theme.colors.outlineVariant }]} />
          <Text style={[styles.detail, { color: theme.colors.onSurfaceVariant }]}>{s.or}</Text>
          <View style={[styles.line, { backgroundColor: theme.colors.outlineVariant }]} />
        </View>

        <ActionButton
          image={require('../../../../assets/images/google-icon.png')}
          label={props.googleLoading ? labels.form.googleLoginLoading : labels.form.googleLogin}
          onPress={props.onGoogle}
          loading={props.googleLoading}
          disabled={props.loading}
        />

        <LinkText label={labels.links.signUp} onPress={props.onSignUp} />
        {!user ? <LinkText label={s.demo} onPress={props.onDemo} /> : null}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  column: { width: '100%', maxWidth: 400, alignSelf: 'center', gap: 14 },
  logo: { width: 110, height: 110, alignSelf: 'center' },
  user: { alignItems: 'center', gap: 2 },
  avatar: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  initial: { fontSize: 30, fontWeight: '700' },
  name: { ...type.title },
  detail: { ...type.detail },
  password: { gap: 8 },
  locked: { ...type.detail, fontWeight: '700', textAlign: 'center' },
  separator: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  line: { flex: 1, height: 1 },
});
