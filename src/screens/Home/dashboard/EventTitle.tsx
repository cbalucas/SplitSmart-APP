/** Nombre del evento con su fecha al lado. Si el nombre es largo se corta él, nunca la fecha. */
import React from 'react';
import { View, Text, StyleProp, TextStyle, StyleSheet } from 'react-native';
import { useLanguage } from '../../../context/LanguageContext';
import { eventDateLabel } from './summary';

interface Props {
  name: string;
  date?: string;
  style: StyleProp<TextStyle>;
  dateStyle: StyleProp<TextStyle>;
  /** Texto extra después de la fecha (por ejemplo el alias); también se puede cortar */
  extra?: string;
}

export const EventTitle: React.FC<Props> = ({ name, date, style, dateStyle, extra }) => {
  const { language } = useLanguage();
  const label = eventDateLabel(date, language);
  return (
    <View style={styles.row}>
      <Text numberOfLines={1} style={[style, styles.shrink]}>{name}</Text>
      {label ? <Text numberOfLines={1} style={dateStyle}> · {label}</Text> : null}
      {extra ? <Text numberOfLines={1} style={[dateStyle, styles.shrink]}> · {extra}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'baseline' },
  shrink: { flexShrink: 1 },
});
