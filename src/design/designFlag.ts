/**
 * Diseño de cada área. Todas usan el nuevo; el clásico queda en el código hasta borrarlo.
 * Las funciones en prueba van en featureFlags.ts.
 */
export type DesignArea =
  | 'shell' // barra superior y carteles, comunes a todas las pantallas
  | 'profile'
  | 'friends'
  | 'home'
  | 'auth'
  | 'create'
  | 'eventDetail';

const APPROVED: Record<DesignArea, boolean> = {
  shell: true,
  profile: true,
  friends: true,
  home: true,
  auth: true,
  create: true,
  eventDetail: true,
};

/** ¿Esta área usa el diseño nuevo? */
export const useDesign = (area: DesignArea): boolean => APPROVED[area];
