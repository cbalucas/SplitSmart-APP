import React, { useState } from 'react';
import {
  TouchableOpacity,
  View,
  Text,
  StyleSheet,
  ViewStyle,
  TextStyle,
  Alert,
  Image
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { getSplittyImage } from '../constants/splitty';
import { Theme } from '../constants/theme';
import Card from './Card';

export interface EventData {
  id: string;
  name: string;
  location?: string;
  startDate: string;
  totalAmount: number;
  currency: string;
  status: 'active' | 'completed' | 'archived';
  isLocked?: boolean;
  type: 'public' | 'private';
  participantCount: number;
  expenseCount: number;
  description?: string;
  settlementCount?: number;
  paidSettlementCount?: number;
  pendingSettlementAmount?: number;
  isExpress?: boolean;
  isShared?: boolean;
  sharedRole?: 'editor' | 'viewer';
}

export interface EventCardProps {
  event: EventData;
  onPress?: (event: EventData) => void;
  onEdit?: (event: EventData) => void;
  onArchive?: (event: EventData) => void;
  onDelete?: (event: EventData) => void;
  style?: ViewStyle;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
}

const EventCard: React.FC<EventCardProps> = ({
  event,
  onPress,
  onEdit,
  onArchive,
  onDelete,
  style,
  isExpanded: isExpandedProp,
  onToggleExpand
}) => {
  const { theme } = useTheme();
  const { t, language } = useLanguage();
  const styles = createStyles(theme);
  const [internalExpanded, setInternalExpanded] = useState(false);

  // Modo controlado si se pasan props, modo interno si no
  const expanded = isExpandedProp !== undefined ? isExpandedProp : internalExpanded;
  const toggleExpanded = () => {
    if (onToggleExpand) {
      onToggleExpand();
    } else {
      setInternalExpanded(v => !v);
    }
  };

  const getStatusColor = (status: string, isLocked?: boolean) => {
    if (status === 'active' && isLocked) return '#FF9800'; // Naranja - Bloqueado
    switch (status) {
      case 'active':
        return '#4CAF50'; // Verde
      case 'completed':
        return '#FF9800'; // Naranja (legado)
      case 'archived':
        return '#9E9E9E'; // Gris
      default:
        return '#9E9E9E';
    }
  };

  const formatCurrency = (amount: number, currency: string) => {
    return new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency: currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  };



  const handleEditPress = (e: any) => {
    e.stopPropagation();
    onEdit?.(event);
  };

  const handleDeletePress = (e: any) => {
    e.stopPropagation();
    onDelete?.(event);
  };

  const canDelete = event.participantCount === 0 && event.expenseCount === 0;

  return (
    <Card style={StyleSheet.flatten([styles.container, style])}>
      <TouchableOpacity
        onPress={() => onPress?.(event)}
        activeOpacity={0.8}
        style={styles.touchable}
      >
        {/* Barra de estado vertical */}
        <View style={[
          styles.statusIndicator,
          { backgroundColor: getStatusColor(event.status, event.isLocked) }
        ]} />
        
        <View style={styles.content}>
          {/* Primera fila: Título, Lápiz, Basura (si aplica) e Icono de Privacidad */}
          <View style={styles.titleRow}>
            <View style={styles.titleContainer}>
              {event.isExpress && (
                <Image
                  source={getSplittyImage(language)}
                  style={{ width: 36, height: 36, resizeMode: 'contain', marginRight: 3 }}
                />
              )}
              <Text style={styles.eventName} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                {event.name}
              </Text>
              {event.isShared && (
                <View style={{
                  backgroundColor: event.sharedRole === 'editor' ? theme.colors.violet + '15' : '#2196F315',
                  borderWidth: 1,
                  borderColor: event.sharedRole === 'editor' ? theme.colors.violet + '60' : '#2196F360',
                  borderRadius: 6,
                  paddingHorizontal: 5,
                  paddingVertical: 1,
                  marginLeft: 4,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 2,
                }}>
                  <MaterialCommunityIcons
                    name={event.sharedRole === 'editor' ? 'pencil' : 'eye'}
                    size={10}
                    color={event.sharedRole === 'editor' ? theme.colors.violet : '#2196F3'}
                  />
                  <Text style={{ fontSize: 9, fontWeight: '700', color: event.sharedRole === 'editor' ? theme.colors.violet : '#2196F3' }}>
                    {event.sharedRole === 'editor' ? 'EDITOR' : 'VISTA'}
                  </Text>
                </View>
              )}
            </View>
            <TouchableOpacity
              onPress={handleEditPress}
              style={styles.editButton}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <MaterialCommunityIcons
                name="pencil"
                size={18}
                color={theme.colors.background === '#0F0F0F' ? '#FF5252' : theme.colors.primary}
              />
            </TouchableOpacity>
            {canDelete && (
              <TouchableOpacity
                onPress={handleDeletePress}
                style={styles.editButton}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <MaterialCommunityIcons
                  name="trash-can-outline"
                  size={18}
                  color={theme.colors.error}
                />
              </TouchableOpacity>
            )}
            <MaterialCommunityIcons
              name={event.type === 'private' ? 'lock' : 'web'}
              size={16}
              color={event.type === 'private' ? '#FFB000' : '#4285F4'}
              style={styles.privacyIcon}
            />
            <TouchableOpacity
              onPress={(e) => { e.stopPropagation(); toggleExpanded(); }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={styles.expandBtn}
            >
              <MaterialCommunityIcons
                name={expanded ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={theme.colors.onSurfaceVariant}
              />
            </TouchableOpacity>
          </View>

          {/* Segunda fila: Fecha y Monto */}
          <View style={styles.dateAmountRow}>
            <View style={styles.dateContainer}>
              <MaterialCommunityIcons
                name="calendar"
                size={16}
                color="#2196F3"
              />
              <Text style={styles.dateText}>
                {formatDate(event.startDate)}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.totalAmount}>
                {formatCurrency(event.totalAmount, event.currency)}
              </Text>
              {(event.pendingSettlementAmount ?? 0) > 0 && (
                <Text style={{ fontSize: 12, color: '#FF9800', fontWeight: '600' }}>
                  {formatCurrency(event.pendingSettlementAmount!, event.currency)}
                </Text>
              )}
            </View>
          </View>
        </View>
      </TouchableOpacity>

      {/* Filas colapsables */}
      {expanded && (
        <View style={styles.expandedContent}>
          {/* Tercera fila: Participantes y Gastos */}
          <View style={styles.statsMainRow}>
            <View style={styles.participantsContainer}>
              <MaterialCommunityIcons
                name="account-group"
                size={16}
                color={theme.colors.background === '#0F0F0F' ? '#FFFFFF' : '#757575'}
              />
              <Text style={styles.statText}>
                {event.participantCount} {event.participantCount !== 1 ? t('eventCard.participants') : t('eventCard.participant')}
              </Text>
            </View>
            <View style={styles.expensesContainer}>
              <MaterialCommunityIcons
                name="cash-multiple"
                size={16}
                color="#388E3C"
              />
              <Text style={styles.statText}>
                {event.expenseCount} {event.expenseCount !== 1 ? t('eventCard.expenses') : t('eventCard.expense')}
              </Text>
            </View>
          </View>

          {/* Cuarta fila: Liquidaciones (solo si hay) */}
          {(event.settlementCount ?? 0) > 0 && (
            <View style={styles.settlementsRow}>
              <MaterialCommunityIcons
                name="scale-balance"
                size={16}
                color={event.paidSettlementCount === event.settlementCount ? '#4CAF50' : '#FF9800'}
              />
              <Text style={styles.statText}>
                {'('}{event.paidSettlementCount}/{event.settlementCount}{')'} {event.settlementCount !== 1 ? t('eventCard.settlements') : t('eventCard.settlement')}
              </Text>
            </View>
          )}

          {/* Ubicación */}
          {event.location && (
            <View style={styles.singleInfoRow}>
              <MaterialCommunityIcons
                name="map-marker"
                size={16}
                color="#F44336"
              />
              <Text style={styles.infoText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                {event.location}
              </Text>
            </View>
          )}

          {/* Descripción */}
          {event.description && (
            <View style={styles.singleInfoRow}>
              <MaterialCommunityIcons
                name="text-box"
                size={16}
                color="#9E9E9E"
              />
              <Text style={styles.infoText} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
                {event.description}
              </Text>
            </View>
          )}
        </View>
      )}
    </Card>
  );
};

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      marginHorizontal: 16,
      marginVertical: 6,
    } as ViewStyle,

    touchable: {
      flexDirection: 'row',
      position: 'relative',
    } as ViewStyle,

    content: {
      flex: 1,
      padding: 12,
      paddingLeft: 16, // Espacio para la barra vertical
    } as ViewStyle,

    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 4,
    } as ViewStyle,

    titleContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
      marginRight: 8,
    } as ViewStyle,

    privacyIcon: {
      marginLeft: 6,
    } as ViewStyle,

    statusIndicator: {
      width: 4,
      height: '100%',
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      borderTopLeftRadius: 12,
      borderBottomLeftRadius: 12,
    } as ViewStyle,

    eventName: {
      fontSize: 18,
      fontWeight: '600',
      color: theme.colors.onSurface,
      flex: 1,
    } as TextStyle,

    dateAmountRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 4,
    } as ViewStyle,

    dateContainer: {
      flexDirection: 'row',
      alignItems: 'center',
    } as ViewStyle,

    dateText: {
      ...theme.typography.bodyMedium,
      color: theme.colors.onSurfaceVariant,
      marginLeft: 6,
    } as TextStyle,

    totalAmount: {
      ...theme.typography.bodyLarge,
      fontWeight: 'bold',
      color: '#2ECC71',
    } as TextStyle,

    editButton: {
      padding: 4,
    } as ViewStyle,

    settlementsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 3,
      gap: 6,
    } as ViewStyle,

    statsMainRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginBottom: 3,
    } as ViewStyle,

    participantsContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
    } as ViewStyle,

    expensesContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      flex: 1,
    } as ViewStyle,

    statText: {
      ...theme.typography.bodyMedium,
      color: theme.colors.onSurfaceVariant,
      marginLeft: 6,
    } as TextStyle,

    singleInfoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 2,
    } as ViewStyle,

    infoText: {
      ...theme.typography.bodyMedium,
      color: theme.colors.onSurfaceVariant,
      marginLeft: 6,
      flex: 1,
    } as TextStyle,

    expandBtn: {
      marginLeft: 4,
      padding: 2,
    } as ViewStyle,

    expandedContent: {
      paddingHorizontal: 12,
      paddingLeft: 16,
      paddingBottom: 10,
    } as ViewStyle,
  });

export default EventCard;