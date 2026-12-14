import { ViewStyle, TextStyle, ImageStyle } from 'react-native';
import { Theme } from '../../../constants/theme';
import { type } from '../../../design/typography';
import { createStyles } from '../styles';

/** Aspecto del diseño nuevo: las mismas claves que ../styles, con bordes finos y botones redondeados. */
export const createModernStyles = (theme: Theme): ReturnType<typeof createStyles> => {
  const base = createStyles(theme);
  const bubble = { borderRadius: 18, elevation: 0, shadowOpacity: 0, borderWidth: 1, borderColor: theme.colors.outlineVariant } as ViewStyle;
  const pill = { borderRadius: 24, borderWidth: 1, borderColor: theme.colors.outline, backgroundColor: theme.colors.surface, minHeight: 44 } as ViewStyle;

  return {
    ...base,
    botAvatar: { ...base.botAvatar, width: 36, height: 36 } as ViewStyle,
    botImage: { width: 36, height: 36, resizeMode: 'contain' } as ImageStyle,
    bubbleBot: { ...base.bubbleBot, ...bubble, borderBottomLeftRadius: 4, maxWidth: '84%' } as ViewStyle,
    bubbleUser: { ...base.bubbleUser, ...bubble, borderWidth: 0, borderBottomRightRadius: 4 } as ViewStyle,
    bubbleSummary: { ...base.bubbleSummary, ...bubble, backgroundColor: theme.colors.surface, borderTopWidth: 1, borderTopColor: theme.colors.outlineVariant } as ViewStyle,
    textSummary: { ...base.textSummary, ...type.body, color: theme.colors.onSurface } as TextStyle,
    textSummaryBold: { ...base.textSummaryBold, ...type.body, fontWeight: '700', color: theme.colors.onSurface } as TextStyle,

    inputArea: { ...base.inputArea, borderTopWidth: 1, borderTopColor: theme.colors.outlineVariant } as ViewStyle,
    inputSectionTitle: { ...type.section, color: theme.colors.onSurfaceVariant } as TextStyle,
    textInput: { ...base.textInput, backgroundColor: theme.colors.surface, minHeight: 44 } as TextStyle,
    actionChip: { ...base.actionChip, ...pill } as ViewStyle,
    actionChipText: { ...type.body, fontWeight: '700', color: theme.colors.onSurface } as TextStyle,
    menuChip: { flexDirection: 'column', gap: 6, borderRadius: 16 } as ViewStyle,

    participantListContainer: { maxHeight: 200 } as ViewStyle,
    participantScrollContent: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 4 } as ViewStyle,
    participantItem: { ...pill, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14 } as ViewStyle,
    participantItemSelected: { backgroundColor: theme.colors.primary + '1A', borderColor: theme.colors.primary } as ViewStyle,
    participantName: { ...base.participantName, flex: 0, flexShrink: 1, ...type.body } as TextStyle,

    listRow: { ...base.listRow, ...pill, paddingVertical: 4, paddingHorizontal: 12, marginBottom: 8, borderRadius: 12, borderColor: theme.colors.outlineVariant } as ViewStyle,
    listName: { ...type.body, flex: 1, color: theme.colors.onSurface } as TextStyle,
    amountBox: { ...base.amountBox, borderColor: theme.colors.outline, borderRadius: 10, minHeight: 40 } as ViewStyle,
    listStatus: { ...type.detail, flex: 1, fontWeight: '700' } as TextStyle,

    confirmBtn: { ...base.confirmBtn, backgroundColor: theme.colors.primary, borderRadius: 24, minHeight: 48 } as ViewStyle,
    confirmBtnText: { ...type.body, fontWeight: '700', color: theme.colors.onPrimary } as TextStyle,
    restartBtn: { ...base.restartBtn, ...pill } as ViewStyle,
  };
};
