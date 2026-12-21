/** Interruptor con los colores del tema (verde en oscuro, azul en claro) en lugar del color del sistema. */
import React from 'react';
import { Switch, SwitchProps } from 'react-native';
import { useTheme } from '../context/ThemeContext';

export const AppSwitch: React.FC<SwitchProps> = ({ trackColor, thumbColor, ios_backgroundColor, ...props }) => {
  const { theme } = useTheme();
  return (
    <Switch
      trackColor={trackColor ?? { false: theme.colors.outline, true: theme.colors.primary }}
      thumbColor={thumbColor ?? '#FFFFFF'}
      ios_backgroundColor={ios_backgroundColor ?? theme.colors.outline}
      {...props}
    />
  );
};
