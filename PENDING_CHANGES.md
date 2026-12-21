# Cambios Pendientes de Registrar — SplitSmart

> **Propósito:** Bitácora de trabajo en curso entre sesiones de chat.
> Registrar aquí TODOS los cambios realizados antes de generar un nuevo APK/AAB.
> Una vez generado el build, mover el contenido a `CHANGELOG.md` y vaciar este archivo.

---

## 🗂️ Versión en desarrollo: v2.1.4

> Cambios realizados después del build de v2.1.3

### 🚀 Nuevas Funcionalidades

- **Compartir**: "Quiénes ingresaron" muestra, al creador del evento, qué participantes ya entraron con un código.
- **Listas**: participantes y amigos siempre ordenados de la A a la Z, y al final los que empiezan con número.
- **Inicio**: una sola opción "Unirme a un evento" (escanear QR o ingresar código), también en el menú de la barra superior.
- **Eventos**: se pueden eliminar aunque tengan participantes; solo los gastos lo impiden (la regla era solo de la app, SQL no cambia).
- **Ayuda**: la Guía de errores de Perfil suma la categoría "Conexión" y cada entrada indica con ícono y color si es OK, advertencia o error; "Crear gasto" tiene nuevo ícono y color.
- **Gastos**: ícono de "No hay gastos" más visible y del mismo tamaño que en Organización y Participantes.
- **Eventos**: ciudad y país en campos aparte (país desde una lista con buscador y bandera), obligatorios al cargar calle y número; las tarjetas muestran solo la dirección.

### 🔧 Correcciones de Bugs

- ✅ **Organización**: el comentario de la actividad ya no queda tapado por el teclado al crear o editar.
- ✅ **Organización**: las actividades ya no desaparecen de la app al sincronizar (`SupabaseSyncService.ts`, prueba en `__tests__/activityPull.test.ts`).
- ✅ **Organización**: borrar una actividad o quitar un responsable ahora llega a la nube y no vuelve a aparecer (`database.ts`, `IndexedDBDatabaseService.ts`).

### 🛠️ Desarrollo (no va en las notas para usuarios)

- Inicio con resumen en `screens/Home/dashboard/` (logo, saldos con detalle, eventos activos, pagos pendientes de eventos bloqueados o cerrados agrupados por participante o por evento con aviso por WhatsApp, accesos rápidos fijos y "Abrir directo en mis eventos"), detrás de la flag "Diseño nuevo". El ícono de la S de la barra lleva al resumen. Si el perfil no tiene participante asociado, ofrece asociarlo.
- Planes: catálogo en `src/constants/plans.ts` y topes del plan gratis (3 activos, 2 bloqueados, 30 cerrados) con aviso, detrás de la flag "Límites del plan gratis".
- Tour del Inicio con resumen (incluye paso "Tu perfil") y al borrar un evento se borran también sus actividades locales.
- Orden A-Z en `utils/sortByName.ts`, aplicado en la capa de datos (`database.ts`, `IndexedDBDatabaseService.ts`).

### ⏳ Pendiente

- Correr `supabase/14-event-members.sql` en DEV y, al publicar, en PROD.
- Límites del plan gratis: probar en el celular con la flag "Límites del plan gratis" (3 activos, 2 bloqueados, 30 cerrados). Sin la flag no limitan a nadie.
- Planes gratis/pago: validar la propuesta de `documentos varios/PLANES.md` (catálogo en `src/constants/plans.ts`, sin aplicar).
- Probar en el teléfono el Inicio con resumen.
- Probar en el teléfono las dos correcciones de actividades y borrar a mano los duplicados que ya existan.

- Confirmar en producción que la 2.1.3 resuelve el error de sincronización de liquidaciones.
- La exportación no incluye actividades de Organización, plantillas, preferencias ni imágenes.
- Probar en un dispositivo: importación completa, íconos de temporada, códigos para compartir y dejar de compartir con dos cuentas.
- Los íconos de temporada y el de DEV no usan las últimas imágenes originales.

> Pendiente para más adelante: borrar las pantallas del diseño clásico, que quedaron sin uso.

---

## 📋 Instrucciones de uso

1. **Al inicio de cada sesión**: leer este archivo para retomar el contexto
2. **Durante la sesión**: agregar cada cambio realizado en la sección correspondiente
3. **Al generar el build**: copiar el contenido a `CHANGELOG.md` y limpiar este archivo
4. **Incrementar versión**: ejecutar `.\versiones.ps1`
