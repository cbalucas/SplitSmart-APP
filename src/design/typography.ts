/**
 * Escala de letra del diseño nuevo: cinco niveles, con 12 como mínimo.
 * Usa la letra del sistema.
 */
export const type = {
  /** Título de pantalla o nombre destacado */
  title: { fontSize: 20, fontWeight: '700' },
  /** Encabezado de un grupo de filas */
  section: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  /** Texto principal de filas y botones */
  body: { fontSize: 15 },
  /** Texto secundario */
  detail: { fontSize: 12 },
  /** Números que se quieren resaltar */
  highlight: { fontSize: 18, fontWeight: '800' },
} as const;
