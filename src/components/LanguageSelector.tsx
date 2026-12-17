import React, { useState } from 'react';
import { TouchableOpacity, StyleSheet, Text } from 'react-native';
import { useLanguage } from '../context/LanguageContext';
import { OptionSheet } from './modern/parts';

interface LanguageSelectorProps {
  size?: number;
  color?: string;
  renderTrigger?: (onPress: () => void) => React.ReactNode;
  // Control externo del modal (para evitar Modals anidados)
  visible?: boolean;
  onClose?: () => void;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({ 
  size = 28, 
  color = '#FFFFFF',
  renderTrigger,
  visible: externalVisible,
  onClose
}) => {
  const { language, setLanguage, t } = useLanguage();
  const [internalVisible, setInternalVisible] = useState(false);

  // Si se pasa visible externamente, usar ese; si no, usar estado interno
  const isControlled = externalVisible !== undefined;
  const modalVisible = isControlled ? externalVisible : internalVisible;
  const openModal = () => { if (!isControlled) setInternalVisible(true); };
  const closeModal = () => {
    if (isControlled) { onClose?.(); }
    else { setInternalVisible(false); }
  };

  const getFlag = () => {
    switch (language) {
      case 'es': return '🇦🇷';
      case 'en': return '🇺🇸';
      case 'pt': return '🇧🇷';
      default: return '🇦🇷';
    }
  };

  const languages = [
    { code: 'es', name: 'Español', flag: '🇦🇷' },
    { code: 'en', name: 'English', flag: '🇺🇸' },
    { code: 'pt', name: 'Português', flag: '🇧🇷' },
  ];

  // El popup ya se cierra solo al elegir
  const handleSelectLanguage = (code: string) => setLanguage(code as 'es' | 'en' | 'pt');

  return (
    <>
      {/* Solo renderizar el trigger si no está en modo controlado externamente */}
      {!isControlled && (
        renderTrigger ? (
          renderTrigger(openModal)
        ) : (
          <TouchableOpacity onPress={openModal} style={styles.container}>
            <Text style={{ fontSize: size }}>{getFlag()}</Text>
          </TouchableOpacity>
        )
      )}

      <OptionSheet
        visible={modalVisible}
        title={t('message.selectLanguage')}
        icon="translate"
        options={languages.map(lang => ({ value: lang.code, label: `${lang.flag}  ${lang.name}` }))}
        selected={language}
        onSelect={handleSelectLanguage}
        onClose={closeModal}
      />
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
