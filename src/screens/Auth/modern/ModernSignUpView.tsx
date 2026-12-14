import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useLanguage } from '../../../context/LanguageContext';
import { Input } from '../../../components';
import { Group, Row } from '../../../components/modern/parts';
import TutorialOverlay, { TourStep } from '../../../components/TutorialOverlay';
import { type } from '../../../design/typography';
import type { signUpLanguage } from '../language';
import { AuthFooter } from './parts';
import { modernStrings } from './strings';

interface Form {
  name: string;
  username: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
  skipPassword: boolean;
}

/** Solo presentación: las validaciones y el alta son las de la pantalla clásica. */
interface Props {
  labels: typeof signUpLanguage['es'];
  form: Form;
  onChange: (field: keyof Form, value: string | boolean) => void;
  onPhone: (value: string) => void;
  hasError: (field: keyof Form) => boolean;
  username: { isValid: boolean; isChecking: boolean; message: string };
  strength: { score: number; label: string; color: string };
  passwordsMatch: boolean | null;
  loading: boolean;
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

export const ModernSignUpView: React.FC<Props> = (props) => {
  const { theme } = useTheme();
  const { language } = useLanguage();
  const s = modernStrings[language] ?? modernStrings.es;
  const { labels, form, username, strength, hasError } = props;

  const scrollRef = React.useRef<ScrollView>(null);
  const dataRef = React.useRef<View>(null);
  const securityRef = React.useRef<View>(null);
  const footerRef = React.useRef<View>(null);
  const securityY = React.useRef(0);

  const usernameColor = username.isValid ? theme.colors.success : username.isChecking ? theme.colors.onSurfaceVariant : theme.colors.error;
  const mismatch = hasError('confirmPassword') || (props.passwordsMatch === false && !!form.confirmPassword);

  const tourSteps: TourStep[] = [
    { ref: dataRef, titleKey: 'tour.signUpModern.data.title', descKey: 'tour.signUpModern.data.desc', popupPosition: 'center', onBeforeShow: () => scrollRef.current?.scrollTo({ y: 0, animated: true }), delay: 400 },
    { ref: securityRef, titleKey: 'tour.signUpModern.security.title', descKey: 'tour.signUpModern.security.desc', popupPosition: 'center', onBeforeShow: () => scrollRef.current?.scrollTo({ y: securityY.current, animated: true }), delay: 400 },
    { ref: footerRef, titleKey: 'tour.signUpModern.create.title', descKey: 'tour.signUpModern.create.desc', popupPosition: 'above' },
  ];

  return (
    <View style={styles.flex}>
      <ScrollView ref={scrollRef} style={styles.flex} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View ref={dataRef} collapsable={false}>
          <Group title={s.yourData}>
            <View style={styles.block}>
              <Input
                label={labels.form.nameLabel}
                required
                value={form.name}
                onChangeText={text => props.onChange('name', text)}
                placeholder={labels.form.namePlaceholder}
                autoCapitalize="words"
                autoCorrect={false}
                error={hasError('name') ? labels.errors.nameRequired : undefined}
                icon="account-outline"
              />
              <View>
                <Input
                  label={labels.form.usernameLabel}
                  required
                  value={form.username}
                  onChangeText={text => props.onChange('username', text)}
                  placeholder={labels.form.usernamePlaceholder}
                  autoCapitalize="none"
                  autoCorrect={false}
                  error={hasError('username') ? (username.message || labels.errors.usernameRequired) : undefined}
                  success={username.isValid}
                  icon="at"
                />
                {username.message && !hasError('username') ? (
                  <View style={styles.status}>
                    <MaterialCommunityIcons name={username.isValid ? 'check-circle' : username.isChecking ? 'progress-clock' : 'close-circle'} size={16} color={usernameColor} />
                    <Text style={[styles.detail, { color: usernameColor }]}>{username.message}</Text>
                  </View>
                ) : null}
              </View>
              <Input
                label={labels.form.phoneLabel}
                required
                value={form.phone}
                onChangeText={props.onPhone}
                placeholder={s.phoneHint}
                keyboardType="phone-pad"
                error={hasError('phone') ? labels.errors.phoneRequired : undefined}
                icon="phone-outline"
              />
              <Input
                label={labels.form.emailLabel}
                value={form.email}
                onChangeText={text => props.onChange('email', text.toLowerCase().replace(/\s/g, ''))}
                placeholder={labels.form.emailPlaceholder}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                icon="email-outline"
              />
            </View>
          </Group>
        </View>

        <View ref={securityRef} collapsable={false} onLayout={event => { securityY.current = event.nativeEvent.layout.y; }}>
          <Group title={labels.form.securitySectionTitle}>
            <Row icon="shield-off-outline" label={labels.form.skipPasswordLabel} checked={form.skipPassword} onPress={() => props.onChange('skipPassword', !form.skipPassword)} />
            {!form.skipPassword ? (
              <View style={styles.block}>
                <Input
                  label={labels.form.passwordLabel}
                  required
                  type="password"
                  value={form.password}
                  onChangeText={text => props.onChange('password', text)}
                  placeholder={labels.form.passwordPlaceholder}
                  error={hasError('password') ? labels.errors.passwordRequired : undefined}
                  icon="lock-outline"
                />
                {form.password ? (
                  <View style={styles.status}>
                    <View style={[styles.bar, { backgroundColor: theme.colors.outlineVariant }]}>
                      <View style={[styles.barFill, { width: `${(strength.score / 5) * 100}%`, backgroundColor: strength.color }]} />
                    </View>
                    <Text style={[styles.detail, { color: strength.color }]}>{strength.label}</Text>
                  </View>
                ) : null}
                <Input
                  label={labels.form.confirmPasswordLabel}
                  required
                  type="password"
                  value={form.confirmPassword}
                  onChangeText={text => props.onChange('confirmPassword', text)}
                  placeholder={labels.form.confirmPasswordPlaceholder}
                  error={mismatch ? labels.errors.passwordMismatch : undefined}
                  success={props.passwordsMatch === true}
                  icon="lock-check-outline"
                />
              </View>
            ) : null}
          </Group>
        </View>
      </ScrollView>

      <View ref={footerRef} collapsable={false}>
        <AuthFooter
          cancelLabel={s.cancel}
          onCancel={props.onCancel}
          submitLabel={props.loading ? labels.form.signUpButtonLoading : labels.form.signUpButton}
          onSubmit={props.onSubmit}
          loading={props.loading}
        />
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
  content: { paddingTop: 16 },
  block: { padding: 14, gap: 12 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  detail: { ...type.detail, fontWeight: '600' },
  bar: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  barFill: { height: 6 },
});
