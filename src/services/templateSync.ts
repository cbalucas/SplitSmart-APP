/**
 * Sincroniza las plantillas de actividades (son de cada usuario, no de un evento).
 *
 * Compara lo local con la nube y gana lo editado más tarde. Para saber si algo que está
 * en el equipo y no en la nube es nuevo (hay que subirlo) o fue borrado desde otro equipo
 * (hay que borrarlo), se recuerda qué ids ya estaban en la nube.
 *
 * Va aparte del resto de la sincronización: si falla (por ejemplo, porque todavía no se
 * corrió supabase/13-activity-templates.sql), no frena nada más ni borra datos.
 */
import { ActivityTemplate } from '../types';

export interface TemplateSyncDeps {
  local: {
    getActivityTemplates(userId: string): Promise<ActivityTemplate[]>;
    /** Guarda tal cual viene (crea o reemplaza, respetando las fechas) */
    saveActivityTemplate(template: ActivityTemplate): Promise<void>;
    /** Quita del equipo sin anotar un borrado para la nube */
    removeActivityTemplate(templateId: string): Promise<void>;
    /** Borradas en este equipo que todavía no se borraron en la nube */
    getDeletedActivityTemplateIds(): Promise<string[]>;
  };
  cloud: {
    fetch(): Promise<{ data: any[] | null; error: any }>;
    upsert(rows: any[]): Promise<{ error: any }>;
  };
  storage: {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
  };
  /** Usuario en la nube (uuid de la sesión) */
  cloudUserId: string;
  /** Todos los ids con los que este usuario guardó plantillas en el equipo */
  ownerIds: string[];
}

const time = (value?: string | null) => (value ? Date.parse(value) || 0 : 0);

export async function syncActivityTemplates({ local, cloud, storage, cloudUserId, ownerIds }: TemplateSyncDeps): Promise<void> {
  const { data, error } = await cloud.fetch();
  // Sin una respuesta válida no se toca nada: una lista vacía por error parecería un borrado
  if (error || !data) throw new Error(error?.message || 'sin respuesta');

  const key = `splitsmart_templates_cloud_${cloudUserId}`;
  const known = new Set<string>(JSON.parse((await storage.getItem(key)) || '[]'));
  const deleted = new Set(await local.getDeletedActivityTemplateIds());
  const remote = new Map<string, any>(data.map(row => [row.id, row]));

  const mine = new Map<string, ActivityTemplate>();
  for (const owner of new Set(ownerIds)) {
    for (const template of await local.getActivityTemplates(owner)) mine.set(template.id, template);
  }

  const toUpload: ActivityTemplate[] = [];
  const inCloud = new Set<string>();

  for (const template of mine.values()) {
    const row = remote.get(template.id);
    if (!row) {
      if (known.has(template.id)) await local.removeActivityTemplate(template.id);
      else toUpload.push(template);
      continue;
    }
    inCloud.add(template.id);
    if (time(template.updatedAt) > time(row.updated_at)) toUpload.push(template);
    else if (time(row.updated_at) > time(template.updatedAt)) {
      await local.saveActivityTemplate({ ...template, name: row.name, tasks: row.tasks ?? [], updatedAt: row.updated_at });
    }
  }

  for (const row of data) {
    if (mine.has(row.id)) continue;
    inCloud.add(row.id);
    if (deleted.has(row.id)) continue;
    await local.saveActivityTemplate({
      id: row.id,
      userId: cloudUserId,
      name: row.name,
      tasks: row.tasks ?? [],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    });
  }

  if (toUpload.length > 0) {
    const now = new Date().toISOString();
    const { error: uploadError } = await cloud.upsert(toUpload.map(template => ({
      id: template.id,
      user_id: cloudUserId,
      name: template.name,
      tasks: template.tasks,
      created_at: template.createdAt || now,
      updated_at: template.updatedAt || now,
    })));
    if (uploadError) throw new Error(uploadError.message);
    toUpload.forEach(template => inCloud.add(template.id));
  }

  await storage.setItem(key, JSON.stringify([...inCloud]));
}
