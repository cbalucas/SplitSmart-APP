# Entorno de desarrollo (DEV) separado de producción

Objetivo: probar esquema, RLS, Edge Functions y borrado de cuenta **sin tocar** la base real.

| Entorno | Proyecto Supabase | Se usa para |
|---------|-------------------|-------------|
| PROD | `lsridozwtehfikzdowoq` (el actual) | Usuarios reales y el AAB de Google Play |
| DEV  | uno nuevo, se crea una sola vez | Probar todo antes de pasarlo a PROD |

El plan gratuito permite 2 proyectos activos, así que alcanza.

## 1. Crear el proyecto DEV (una sola vez)
1. supabase.com → **New project** → nombre `SplitSmart-DEV`. Anota la contraseña de la base.
2. **Settings → API**: copia *Project URL* y la clave *anon public*.

## 2. Cargar el esquema en DEV
Desde la raíz del repo, en PowerShell:

```powershell
.\supabase\build-dev-setup.ps1
```

Genera `supabase\_dev-setup-all.sql` (01, 02, 07, 08, 09 y 11, en orden; el 03–06 no hacen falta en una base nueva).
Pégalo completo en **SQL Editor del proyecto DEV** y ejecútalo. **Verifica que arriba a la izquierda diga SplitSmart-DEV.**
Si da timeout, ejecútalo por partes (un archivo a la vez, en el mismo orden).

## 3. Desplegar la Edge Function en DEV
Dashboard DEV → **Edge Functions → Deploy a new function** → nombre `delete-account` → pega el contenido de
`supabase/functions/delete-account/index.ts` → Deploy. (No hay secretos que configurar.)

## 4. Login con Google en DEV (solo si vas a probarlo)
DEV → **Authentication → Providers → Google**: usa el mismo Web Client ID/Secret que PROD.
Authentication → URL Configuration: copia las mismas *Redirect URLs* que PROD.

## 5. Apuntar la app a DEV
```powershell
copy .env.development.example .env.development
```
Completa `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_ANON_KEY` con los de DEV.

Cómo lo resuelve Expo:
- `npx expo start` (development) lee `.env.development` y **pisa** lo de `.env` → usas DEV.
- El AAB de Google Play (`build-aab.ps1`, production) **no** lee `.env.development` → usa `.env` = PROD.

Para volver a PROD durante el desarrollo, renombra o borra `.env.development`.

## 6. Reglas para no romper PROD
- Todo cambio de base va en un archivo numerado (`12-….sql`). Primero se corre en **DEV**; cuando funciona, en **PROD**.
- Preferir cambios aditivos (agregar columnas/tablas). Renombrar o borrar rompe a las versiones viejas de la app.
- Antes de tocar PROD: respaldo manual (Database → Backups, o `pg_dump`).
- `build-aab.ps1` muestra la URL de Supabase del build y pide confirmar que es PRODUCCIÓN; se niega si `.env` es igual a `.env.development`.

## Opción avanzada: Supabase local con Docker
Con Docker Desktop (ya instalado) se puede correr una base local sin crear proyecto en la nube:
`npx supabase init` → `npx supabase start` (la primera vez descarga varias imágenes, ~2 GB).
Hay que convertir los scripts `supabase/*.sql` a migraciones, por eso es más trabajo que el proyecto DEV en la nube.
Se puede hacer más adelante si hace falta.
