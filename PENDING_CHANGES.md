# Cambios Pendientes de Registrar — SplitSmart

> **Propósito:** Bitácora de trabajo en curso entre sesiones de chat.
> Registrar aquí TODOS los cambios realizados antes de generar un nuevo APK/AAB.
> Una vez generado el build, mover el contenido a `CHANGELOG.md` y vaciar este archivo.

---

## 🗂️ Versión en desarrollo: v2.1.2

> Cambios realizados después del build de v2.1.1

### 🛠️ Desarrollo (no va en las notas para usuarios)

- Los scripts de build preguntan el ambiente (PROD / DEV), lo aplican con `build-env.ps1` y verifican qué base quedó en el archivo. `build-apk-dev.ps1` compila siempre contra DEV (antes usaba producción).

### ⏳ Pendiente

- La exportación no incluye actividades de Organización, plantillas, preferencias ni imágenes.
- Probar en un dispositivo una importación completa y los íconos de temporada.

> Pendiente para más adelante: borrar las pantallas del diseño clásico, que quedaron sin uso.

---

## 📋 Instrucciones de uso

1. **Al inicio de cada sesión**: leer este archivo para retomar el contexto
2. **Durante la sesión**: agregar cada cambio realizado en la sección correspondiente
3. **Al generar el build**: copiar el contenido a `CHANGELOG.md` y limpiar este archivo
4. **Incrementar versión**: ejecutar `.\versiones.ps1`
