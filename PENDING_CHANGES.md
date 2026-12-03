# Cambios Pendientes de Registrar — SplitSmart

> **Propósito:** Bitácora de trabajo en curso entre sesiones de chat.
> Registrar aquí TODOS los cambios realizados antes de generar un nuevo APK/AAB.
> Una vez generado el build, mover el contenido a `CHANGELOG.md` y vaciar este archivo.

---

## 🗂️ Versión en desarrollo: v2.0.3

> Cambios realizados después del build de v2.0.2

### 🚀 Nuevas Funcionalidades

_(ninguna aún)_

### 🔧 Correcciones de Bugs

- **Splash**: se quitó el fondo azul; ahora usa el fondo de la app (claro `#F8F9FA` / oscuro `#0F0F0F`) con el logo transparente.
- **Violeta**: color único del tema (`violet`/`onViolet`: `#7C3AED` claro, `#A78BFA` oscuro) en lugar de `#9C27B0` fijo; mejor contraste y distinto del azul. Color de "archivado" en oscuro más claro.

### ✨ Mejoras

_(ninguna aún)_

### 📁 Archivos Modificados

- `app.json`, `src/constants/theme.ts`, `EventCard`, `HeaderBar`, `EventDetail`, `Home`, `ProfileScreen`, `CreateEvent`
- (no versionado) `android/app/src/main/res`: colores, estilos y logos del splash

---

## 📋 Instrucciones de uso

1. **Al inicio de cada sesión**: leer este archivo para retomar el contexto
2. **Durante la sesión**: agregar cada cambio realizado en la sección correspondiente
3. **Al generar el build**: copiar el contenido a `CHANGELOG.md` y limpiar este archivo
4. **Incrementar versión**: ejecutar `.\versiones.ps1`
