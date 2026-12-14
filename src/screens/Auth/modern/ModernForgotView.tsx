import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../../context/ThemeContext';
import { useLanguage } from '../../../context/LanguageContext';
import { Input } from '../../../components';
import { type } from '../../../design/typography';
import type { forgotPasswordLanguage } from '../language';
import { AuthFooter, LinkText } from './parts';
import { modernStrings } from './strings';

/** Solo presentación: el restablecimiento lo resuelve la pantalla clásica. */
interface Props {
  labels: typeof forgotPasswordLanguage['es'];
  credential: string;
  onCredential: (value: string) => void;
  error?: string;
  loading: boolean;
  onSubmit: () => void;
  onCancel: () => void;
  onSignUp: () => void;
}

export const ModernForgotView: React.FC<Props> = (props) => {
  const { theme } = useTheme();
  const { language } = useLanguage();
  const s = modernStrings[language] ?? modernStrings.es;
  const { labels } = props;

  return (
    <View style={styles.flex}>
      <ScrollView style={styles.flex} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          <View style={[styles.icon, { backgroundColor: theme.colors.primary + '1A' }]}>
            <MaterialCommunityIcons name="lock-reset" size={36} color={theme.colors.primary} />
          </View>
          <Text style={[styles.text, { color: theme.colors.onSurfaceVariant }]}>{labels.form.infoText}</Text>
          <Input
            label={labels.form.credentialLabel}
            required
            value={props.credential}
            onChangeText={props.onCredential}
            placeholder={labels.form.credentialPlaceholder}
            autoCapitalize="none"
            autoCorrect={false}
            error={props.error}
            icon="account-search-outline"
            returnKeyType="go"
            onSubmitEditing={props.onSubmit}
          />
          <LinkText label={labels.links.createAccount} onPress={props.onSignUp} />
        </View>
      </ScrollView>
      <AuthFooter
        cancelLabel={s.cancel}
        onCancel={props.onCancel}
        submitLabel={props.loading ? labels.form.resetButtonLoading : labels.form.resetButton}
        onSubmit={props.onSubmit}
        loading={props.loading}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  column: { width: '100%', maxWidth: 400, alignSelf: 'center', gap: 16 },
  icon: { width: 72, height: 72, borderRadius: 36, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  text: { ...type.body, textAlign: 'center' },
});
