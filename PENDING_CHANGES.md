# Cambios Pendientes de Registrar — SplitSmart

> **Propósito:** Bitácora de trabajo en curso entre sesiones de chat.
> Registrar aquí TODOS los cambios realizados antes de generar un nuevo APK/AAB.
> Una vez generado el build, mover el contenido a `CHANGELOG.md` y vaciar este archivo.

---

## 🗂️ Versión en desarrollo: v2.0.2

> Cambios realizados después del build de v2.0.1

### 🚀 Nuevas Funcionalidades

- **Vincular una cuenta local con Google:** si al ingresar con Google no hay una cuenta local con el mismo email y existen cuentas locales, se pregunta si se quiere vincular con alguna. Se elige la cuenta, se pide su contraseña y se unifica: se le pone el email de Google y el id de Supabase, conserva todos sus eventos y amigos y se suben a la nube. Los ingresos siguientes con Google entran a esa misma cuenta. Con "No, usar una cuenta nueva" se crea una cuenta nueva como antes. Una cuenta local con el mismo email ahora también se enlaza al id de Supabase.

### 🔧 Correcciones de Bugs

- **Ícono de la app:** ícono adaptativo con fondo transparente y solo la "S" dentro de la zona segura (antes llevaba fondo azul y el logo con texto recortado).
- **Aviso de nueva versión:** se consultan Play Store y `latest-version.json` y se usa la versión más nueva (antes, si Play devolvía una versión vieja, nunca se miraba el JSON y el aviso no salía).
- **Contraste del lila** (etiqueta de conversión de moneda y tecla de borrar) en modo claro y oscuro.

### ✨ Mejoras

- **Optimización de código (R8):** `android.enableMinifyInReleaseBuilds` y `enableShrinkResourcesInReleaseBuilds` en `android/gradle.properties` + reglas en `android/app/proguard-rules.pro` (la carpeta `android/` no se versiona: si se regenera con `expo prebuild`, repetir). Subir `mapping.txt` a Play Console junto con el AAB.
- **Acciones del evento reordenadas:** fila de 3 botones (Compartir · Bloquear/Desbloquear/Reactivar · Cerrar). "Compartir" abre un menú con Resumen, Detalle, Invitar QR y Organización. Texto de la guía actualizado.
- Entorno DEV de Supabase separado de producción (`supabase/DEV-SETUP.md`, `.env.development`) y chequeo de base de datos en `build-aab.ps1`.

### 📁 Archivos Modificados

- `src/context/AuthContext.tsx`, `src/components/LinkLocalAccountModal.tsx` (nuevo), `App.tsx`, `src/context/LanguageContext.tsx`
- `src/services/UpdateService.ts`, `src/constants/theme.ts`, `src/screens/EventDetail/styles.ts`
- `app.json`, `assets/splitsmart/adaptive-foreground.png`
- `__tests__/googleLink.test.tsx`, `__tests__/updateService.test.ts`

---

## 📋 Instrucciones de uso

1. **Al inicio de cada sesión**: leer este archivo para retomar el contexto
2. **Durante la sesión**: agregar cada cambio realizado en la sección correspondiente
3. **Al generar el build**: copiar el contenido a `CHANGELOG.md` y limpiar este archivo
4. **Incrementar versión**: ejecutar `.\versiones.ps1`
