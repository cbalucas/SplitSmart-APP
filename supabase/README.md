# Scripts SQL de Supabase — orden de ejecución

Se ejecutan en **Supabase Dashboard → SQL Editor**, en el orden del prefijo numérico.

## Instalación desde cero (base vacía)

Ejecutar **en este orden**:

| Nº | Archivo | Qué hace |
|----|---------|----------|
| 01 | `01-schema.sql` | Tablas, índices, triggers y funciones base. Ya incluye actividades y `short_code`. |
| 02 | `02-rls.sql` | Políticas de seguridad (RLS). **Ejecutar UNA sola vez** (no es idempotente). |
| 07 | `07-lww-sync.sql` | Last-Write-Wins por `updated_at` (sincronización sin pisar cambios nuevos). |
| 08 | `08-shared-collaboration.sql` | Colaboradores (editor/viewer) en eventos compartidos. |
| 09 | `09-receipts-storage.sql` | Bucket privado `receipts` + políticas (fotos de comprobantes). |
| 11 | `11-delete-account.sql` | Función `delete_user_data` (solo `service_role`) para eliminar cuenta. Requiere desplegar la Edge Function `delete-account`. |

En una base nueva **se saltean 03–06**: el `01-schema.sql` ya incluye lo que hacen.

## Migraciones para bases ANTIGUAS (idempotentes)

Solo si tu base se creó con una versión previa. Ejecutarlas **antes de `08`**:

| Nº | Archivo | Cuándo |
|----|---------|--------|
| 03 | `03-fix-participants-recursion.sql` | Si aparece "infinite recursion detected in policy for relation participants". |
| 04 | `04-add-activities.sql` | Si falta la tabla `activities` (Organización). |
| 05 | `05-add-activity-description.sql` | Si `activities` no tiene la columna `description`. |
| 12 | `12-add-activity-icon.sql` | Antes de publicar la versión con íconos en actividades (columna `icon`). |
| 13 | `13-activity-templates.sql` | Para que las plantillas de actividades se compartan entre app y web. |
| 06 | `06-add-short-code.sql` | Si `shared_events` no tiene `short_code` (ingreso por código). |

> ⚠️ `04` recrea las políticas de actividades. Si se ejecuta **después** de `08`, deshace el permiso de
> escritura de los editores. Por eso el orden numérico importa.

## Eliminación de cuenta (requisito de Google Play)

1. Ejecutar `11-delete-account.sql` en el SQL Editor.
2. Desplegar la función: `supabase functions deploy delete-account` (usa las variables que inyecta Supabase; no hay que configurar secretos).
3. En la app: Perfil → Datos y respaldo → *Eliminar mi cuenta*. La función verifica el JWT, borra las fotos del bucket `receipts`
   de los eventos del usuario, llama a `delete_user_data` y elimina el usuario de `auth.users`.

## Mantenimiento (puntuales)

| Nº | Archivo | Qué hace |
|----|---------|----------|
| 10 | `10-merge-duplicate-self-participants.sql` | Fusiona "amigos propios" duplicados (v1.10.6). Tiene vista previa y luego aplica. |

## 🗑️ Dejar TODA la base en cero

**`99-wipe-all-data.sql`** — borra **todos los datos** de forma **irreversible** y conserva la estructura
(tablas, funciones, triggers, políticas):

- Vacía las 18 tablas de `public` con `TRUNCATE ... RESTART IDENTITY CASCADE`
  (incluye `event_collaborators`, `shared_events`, `app_versions`) y reinicia los contadores.
- Borra los usuarios de autenticación (`auth.users`).
- **No** borra las fotos del bucket `receipts` (Supabase no permite borrarlas por SQL):
  Dashboard → **Storage → receipts → seleccionar todo → Delete**.

Después de ejecutarlo hay que limpiar también cada dispositivo (si no, la sync interpretará lo que
falta en la nube como "borrado" o intentará subir datos de usuarios que ya no existen):
- **App:** Perfil → borrar datos, o desinstalar/reinstalar.
- **Web:** DevTools → Application → *Clear site data*.
- Volver a registrarse / iniciar sesión.

> Para **reconstruir** todo desde cero (estructura incluida) en vez de solo vaciar: eliminar el esquema
> `public` y volver a correr la instalación 01 → 02 → 07 → 08 → 09.

## Entorno de desarrollo

Ver `DEV-SETUP.md` para crear un proyecto DEV separado de producción.
