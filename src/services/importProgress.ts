/** Pasos del flujo de unión a un evento compartido (para el popup de diagnóstico). */
export type ImportStepId =
  | 'fetch'         // obtener snapshot desde la nube
  | 'event'         // crear evento local
  | 'participants'  // participantes + vínculos al evento
  | 'expenses'      // gastos y splits
  | 'settlements'   // pagadores, liquidaciones y consolidación
  | 'organization'  // actividades (hoy NO viajan en el snapshot)
  | 'collaborator'  // alta en event_collaborators (habilita escritura en la nube)
  | 'sync'
  | 'verify';        // verificación de integridad del evento importado         // push inicial a la nube

export type ImportStepStatus = 'pending' | 'running' | 'ok' | 'error' | 'skipped';

/** `detail` = texto técnico o código (p.ej. 'NO_SESSION'); `data` = payload estructurado (p.ej. reporte de integridad). */
export type ImportProgressFn = (step: ImportStepId, status: ImportStepStatus, detail?: string, data?: any) => void;

export const IMPORT_STEP_ORDER: ImportStepId[] = [
  'fetch', 'event', 'participants', 'expenses', 'settlements', 'organization', 'collaborator', 'sync', 'verify',
];
