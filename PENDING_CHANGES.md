# Cambios Pendientes de Registrar — SplitSmart

> **Propósito:** Bitácora de trabajo en curso entre sesiones de chat.
> Registrar aquí TODOS los cambios realizados antes de generar un nuevo APK/AAB.
> Una vez generado el build, mover el contenido a `CHANGELOG.md` y vaciar este archivo.

---

## 🗂️ Versión en desarrollo: v2.0.5

> Cambios realizados después del build de v2.0.4

### 🚀 Nuevas Funcionalidades

- **Diseño nuevo (en prueba, solo desarrollo)**: flag en `src/design/designFlag.ts`; incluye Perfil con su tour, barra superior y carteles. En Play Store sigue el clásico hasta marcar cada área como aprobada.

### 🔧 Correcciones de Bugs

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
