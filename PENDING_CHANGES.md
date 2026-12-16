# Cambios Pendientes de Registrar — SplitSmart

> **Propósito:** Bitácora de trabajo en curso entre sesiones de chat.
> Registrar aquí TODOS los cambios realizados antes de generar un nuevo APK/AAB.
> Una vez generado el build, mover el contenido a `CHANGELOG.md` y vaciar este archivo.

---

## 🗂️ Versión en desarrollo: v2.0.5

> Cambios realizados después del build de v2.0.4

### 🚀 Nuevas Funcionalidades

- **Diseño nuevo (en prueba, solo desarrollo)**: flag en `src/design/designFlag.ts`; incluye Inicio, Perfil, Amigos (aprobado) y alta/edición de evento, carga de gastos, evento express y acceso (login, registro, recuperar contraseña) con sus tours, barra superior y carteles. En Play Store sigue el clásico hasta marcar cada área como aprobada.

- **Diseño nuevo, detalle del evento** (flag `eventDetail`): pestañas Resumen, Gastos y Organización, con el detalle del gasto en un popup. Participantes sigue con el clásico.
- **Plantillas de actividades compartidas entre app y web** (requiere `supabase/13-activity-templates.sql` en DEV y PROD).
- **Carga y edición de gastos** (diseño nuevo): filtro por nombre en quién pagó y en división (desde 6 participantes); la categoría pasa debajo del comprobante.
- **Gastos desde Organización** (diseño nuevo): carga actividades como gastos, sin monto, con quién pagó y el ícono de la actividad.
- **Tarjetas de gasto** (diseño nuevo): muestran quiénes no participan; "Otros" tiene ícono de etiqueta.
- **Íconos en actividades** (diseño nuevo): automático según el título y se puede elegir al crear o editar.

> ⚠️ **Antes de publicar:** ejecutar `supabase/12-add-activity-icon.sql` en DEV y en PRODUCCIÓN. Sin la columna, el ícono elegido queda solo en el equipo (el resto sincroniza igual).

### 🔧 Correcciones de Bugs

- **Amigos que no aparecían** en cuentas locales enlazadas con la nube (se buscaban solo por el id local). También evita duplicar el amigo propio y que se repitan nombres.
- **Montos**: la coma o el punto son el decimal (antes "12,5" se guardaba como 125) y se muestran con separador de miles.
- **Botón atrás en alta/edición de evento**: salía sin avisar aunque hubiera datos cargados.
- **Tema oscuro**: el gris azulado (botón "Cierre Aut.", eventos cerrados, estadísticas y menú) ahora se lee; color del tema `slate`.

### ✨ Mejoras

- **Perfil → Preferencias**: Inicio automático, Chat avanzado y Agregarme a mis eventos ahora son botones iguales al resto.

### 📁 Archivos Modificados

_(ninguno aún)_

---

## 📋 Instrucciones de uso

1. **Al inicio de cada sesión**: leer este archivo para retomar el contexto
2. **Durante la sesión**: agregar cada cambio realizado en la sección correspondiente
3. **Al generar el build**: copiar el contenido a `CHANGELOG.md` y limpiar este archivo
4. **Incrementar versión**: ejecutar `.\versiones.ps1`
