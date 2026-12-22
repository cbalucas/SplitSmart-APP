# Cambios Pendientes de Registrar — SplitSmart

> **Propósito:** Bitácora de trabajo en curso entre sesiones de chat.
> Registrar aquí TODOS los cambios realizados antes de generar un nuevo APK/AAB.
> Una vez generado el build, mover el contenido a `CHANGELOG.md` y vaciar este archivo.

---

## 🗂️ Versión en desarrollo: v2.1.5

> Cambios realizados después del build de v2.1.4

_(ninguno aún)_

### ⏳ Pendiente

- **Antes de publicar la 2.1.4**: correr `supabase/14-event-members.sql` y `supabase/15-participant-nickname.sql` en Supabase PROD (sin la columna `nickname` falla la sincronización de participantes).
- Probar el apodo en el teléfono: crear/editar un amigo con apodo o solo con apodo, verlo como «Apodo (Nombre)» en eventos, gastos, saldos y WhatsApp, y buscar por apodo.
- Probar los avisos de parecido al cargar un amigo (mismo nombre con otro apodo, mismo apodo con otro nombre, nombre que es apodo de otro).
- Probar el chat avanzado con frases libres (evento y gasto).
- El apodo todavía no se puede cargar desde el alta rápida de un participante dentro de un evento, solo desde Amigos.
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
