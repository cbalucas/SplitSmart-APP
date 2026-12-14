import { MaterialCommunityIcons } from '@expo/vector-icons';

/**
 * Funcionalidades planificadas. Con la lista vacía, el botón "Próximamente"
 * no aparece en el Perfil. Los textos son claves de LanguageContext.
 */
export const COMING_SOON: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  titleKey: string;
  descKey: string;
}[] = [
  { icon: 'cash-check', titleKey: 'notifications.paymentReceived', descKey: 'notifications.paymentReceivedDesc' },
];
