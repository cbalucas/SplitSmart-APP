# Cambios Pendientes de Registrar — SplitSmart

> **Propósito:** Bitácora de trabajo en curso entre sesiones de chat.
> Registrar aquí TODOS los cambios realizados antes de generar un nuevo APK/AAB.
> Una vez generado el build, mover el contenido a `CHANGELOG.md` y vaciar este archivo.

---

## 🗂️ Versión en desarrollo: v2.0.1

> Cambios realizados después del build de v2.0.0

### 🚀 Nuevas Funcionalidades

- **Popup de progreso al unirse a un evento (QR/código):** muestra paso a paso Evento, Participantes, Gastos, Pagadores y liquidaciones, Organización, Colaborador, Sincronización y Verificación, con el error exacto si algo falla.
- **Compartir el evento COMPLETO (snapshot v2):** ahora viajan pagadores múltiples, liquidaciones, consolidación, actividades de Organización y datos de moneda (web y móvil).
- **Compartir exige evento sincronizado:** al generar/refrescar el QR se fuerza la sincronización y se verifica que todo esté en la nube antes de crear el share.
- **Verificador de integridad (web y móvil):** detecta huérfanos, referencias rotas, duplicados y descuadres; ofrece reparación segura. Botón en Perfil → Datos y respaldo y paso automático tras importar. Alertas en es/en/pt.
- **Comprobantes (fotos) en Supabase Storage:** se suben al sincronizar y se ven en todos los dispositivos (descarga a demanda). Requiere `supabase/receipts-storage.sql`.

- **Eliminar mi cuenta (requisito de Google Play):** Perfil → Datos y respaldo → *Eliminar mi cuenta* borra la cuenta, los datos, las fotos en la nube y los datos locales. Incluye Edge Function `delete-account` y `supabase/11-delete-account.sql`. Textos en es/en/pt.
- **Páginas web de privacidad y eliminación de cuenta:** `docs/privacy-policy.html` actualizada y nueva `docs/delete-account.html`.

### 🔧 Correcciones de Bugs

- Importación de evento compartido atómica (transacción en móvil, rollback en web): ya no quedan eventos a medias ni reintentos que fallan por UNIQUE.
- Importación tolerante: pagadores/participantes ausentes del snapshot se reemplazan en vez de romper por FK.
- Importar tu propio QR ya no te degrada a "visualizador" de tu propio evento.
- El pull ya no pisa el comprobante local con valores vacíos o rutas de otro celular.
- Errores de compartir/importar traducidos a es/en/pt.

### ✨ Mejoras

- Mensajes de error de importación con el detalle técnico real para diagnosticar.
- Tests nuevos: integridad (8) y comprobantes (7).

### 📁 Archivos Modificados

- Nuevos: `supabase/11-delete-account.sql`, `supabase/functions/delete-account/index.ts`, `docs/delete-account.html`, `src/services/importProgress.ts`, `src/services/ReceiptStorageService.ts`, `src/services/integrity/*`, `src/components/ReceiptImage.tsx`, `supabase/receipts-storage.sql`, `__tests__/integrity.test.ts`, `__tests__/receipts.test.ts`
- Modificados: `AuthContext.tsx`, `tsconfig.json`, `docs/privacy-policy.html`, `database.ts`, `IndexedDBDatabaseService.ts`, `IDatabaseService.ts`, `SupabaseSyncService.ts`, `SharedEventService.ts`, `DataContext.tsx`, `LanguageContext.tsx`, `Home/index.tsx`, `Home/language.ts`, `EventDetail/index.tsx`, `CreateExpense/index.tsx`, `SettlementItem.tsx`, `ProfileScreen/index.tsx`

---

## 📋 Instrucciones de uso

1. **Al inicio de cada sesión**: leer este archivo para retomar el contexto
2. **Durante la sesión**: agregar cada cambio realizado en la sección correspondiente
3. **Al generar el build**: copiar el contenido a `CHANGELOG.md` y limpiar este archivo
4. **Incrementar versión**: ejecutar `.\versiones.ps1`
