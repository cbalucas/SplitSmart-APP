# Cambios Pendientes de Registrar — SplitSmart

> **Propósito:** Bitácora de trabajo en curso entre sesiones de chat.
> Registrar aquí TODOS los cambios realizados antes de generar un nuevo APK/AAB.
> Una vez generado el build, mover el contenido a `CHANGELOG.md` y vaciar este archivo.

---

## 🗂️ Versión en desarrollo: v2.1.1

> Cambios realizados después del build de v2.1.0

### 🚀 Nuevas Funcionalidades

_(ninguna aún)_

### 🔧 Correcciones de Bugs

- **Importar datos**: se conservan los participantes dependientes, los gastos con varios pagadores, la moneda original con su cotización, el comentario de cierre, los datos de evento compartido y el vínculo de cada amigo con su usuario.
- **Importar datos**: se puede elegir el archivo aunque el teléfono no lo marque como JSON.
- **Web**: exportar descarga el archivo; importar queda deshabilitado (borraba los datos y fallaba).
- **Amigo propio**: si ya existe sin vincular (mismo email), se vincula en vez de ofrecer crearlo y dar error.
- **Perfil**: se muestra el alias/CBU.

### ✨ Mejoras

- **Gastos**: el ícono sale del título (antes, el de la categoría). Gana la primera palabra reconocida; la categoría automática usa la misma regla.
- **Perfil**: ícono en email, teléfono y alias; el teléfono se muestra como "(+54) 3516175809" (solo visual).
- **Participantes**: el ícono de "Pagó" va en rojo.

### 🛠️ Desarrollo (no va en las notas para usuarios)

- `npm start`, `web` y `android` arrancan contra DEV (`scripts/dev.js`); `build-aab.ps1` restaura `NODE_ENV`.

### 📁 Archivos Modificados

- `src/context/DataContext.tsx`, `src/screens/ProfileScreen/` (index y modern)
- `src/utils/`: linkSelfParticipant (nuevo), expenseFromActivity, suggestCategory, phone
- `src/constants/activityIcons.ts`, `src/screens/EventDetail/modern/ModernParticipantsView.tsx`

### ⏳ Pendiente

- La exportación no incluye actividades de Organización, plantillas, preferencias ni imágenes.
- Probar en un dispositivo una importación completa.

> Pendiente para más adelante: borrar las pantallas del diseño clásico, que quedaron sin uso.

---

## 📋 Instrucciones de uso

1. **Al inicio de cada sesión**: leer este archivo para retomar el contexto
2. **Durante la sesión**: agregar cada cambio realizado en la sección correspondiente
3. **Al generar el build**: copiar el contenido a `CHANGELOG.md` y limpiar este archivo
4. **Incrementar versión**: ejecutar `.\versiones.ps1`
