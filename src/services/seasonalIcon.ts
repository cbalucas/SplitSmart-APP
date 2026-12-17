import { useEffect } from 'react';
import { AppState } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { seasonalIconFor } from '../utils/seasonalIcon';

// null en web, iOS y Expo Go: ahí el ícono no cambia
const SeasonalIcon = requireOptionalNativeModule<{ setIcon(name: string): Promise<boolean> }>('SeasonalIcon');

/** Al pasar la app a segundo plano deja puesto el ícono de la fecha. */
export function useSeasonalIcon(): void {
  useEffect(() => {
    if (!SeasonalIcon) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'background') return;
      SeasonalIcon.setIcon(seasonalIconFor(new Date())).catch((e) =>
        console.warn('⚠️ No se pudo cambiar el ícono:', e?.message || e)
      );
    });
    return () => sub.remove();
  }, []);
}
