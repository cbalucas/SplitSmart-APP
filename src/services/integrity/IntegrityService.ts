/**
 * IntegrityService.ts
 *
 * Orquesta el verificador de integridad sobre cualquier implementación de BD
 * (móvil SQLite o web IndexedDB) que exponga loadIntegrityDataset/applyIntegrityFixes.
 */
import { checkIntegrity, collectFixes, IntegrityFix, IntegrityIssue, IntegrityReport } from './checkIntegrity';

interface IntegrityCapableDb {
  loadIntegrityDataset?(eventId?: string): Promise<any>;
  applyIntegrityFixes?(fixes: IntegrityFix[]): Promise<number>;
}

export const IntegrityService = {
  /** Verifica un evento (eventId) o todos. Nunca lanza: ante error devuelve un reporte con el fallo. */
  async check(db: IntegrityCapableDb, eventId?: string): Promise<IntegrityReport> {
    if (!db.loadIntegrityDataset) {
      return { checkedEvents: 0, issues: [], errors: 0, warnings: 0, fixable: 0 };
    }
    try {
      const ds = await db.loadIntegrityDataset(eventId);
      return checkIntegrity(ds, eventId ? [eventId] : undefined);
    } catch (e: any) {
      const issue: IntegrityIssue = {
        severity: 'error', code: 'CHECK_FAILED', eventId,
        message: `No se pudo verificar: ${e?.message || e}`,
        params: { error: String(e?.message || e) },
      };
      return { checkedEvents: 0, issues: [issue], errors: 1, warnings: 0, fixable: 0 };
    }
  },

  /** Aplica las reparaciones seguras de los problemas indicados. Devuelve cuántas se aplicaron. */
  async repair(db: IntegrityCapableDb, issues: IntegrityIssue[]): Promise<number> {
    if (!db.applyIntegrityFixes) return 0;
    const fixes = collectFixes(issues);
    if (fixes.length === 0) return 0;
    return db.applyIntegrityFixes(fixes);
  },
};

export default IntegrityService;
