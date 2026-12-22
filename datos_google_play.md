# Datos para publicación en Google Play Store — SplitSmart

---

## 1. Crear la aplicación en la consola

| Campo | Valor |
|---|---|
| **Nombre de la app** | SplitSmart |
| **Idioma predeterminado** | Español (es-419) |
| **Idiomas adicionales** | Inglés (en-US), Portugués (pt-BR) |
| **Tipo** | Aplicación |
| **Precio** | Gratis |
| **Package ID** | com.cbalucas.splitsmart |

---

## 2. Ficha de Play Store (Marketing)

### Nombre de la app *(máx. 50 caracteres)*
```
SplitSmart – Divide gastos fácil
```

### Descripción breve *(máx. 80 caracteres)*
```
Divide gastos con amigos y grupos. Funciona sin internet; respaldo opcional con Google.
```

### Descripción larga *(máx. 4000 caracteres)*

**Español:**
```
SplitSmart es la forma más inteligente y segura de gestionar gastos compartidos con amigos, familia o compañeros de trabajo.

¿Fuiste de viaje? ¿Compartiste una cena? ¿Vivís con compañeros de piso? SplitSmart te permite registrar cada gasto, ver quién debe a quién y liquidar cuentas de forma transparente y sencilla, todo desde tu teléfono. Funciona sin internet y, si lo deseas, puedes iniciar sesión con Google para respaldar y sincronizar tus datos.

✨ FUNCIONALIDADES PRINCIPALES

💰 División de gastos
• Registrá gastos y dividilos automáticamente entre los participantes
• Excluí a personas puntuales de un gasto específico
• Visualizá quién debe qué en tiempo real

👥 Gestión de participantes
• Amigos permanentes y participantes temporales por evento
• Balances individuales claros y detallados

📤 Compartir
• Enviá por WhatsApp el resumen, el detalle o las tareas del evento
• Avisale a quien cobra cuando marcás un pago
• Convertí las tareas del evento en gastos

📋 Eventos y grupos
• Organizá los gastos por eventos: viajes, cenas, convivencias
• Estados: activo, bloqueado y cerrado
• Adjuntá fotos de comprobantes a cada gasto

💱 Multi-moneda
• Soporte para ARS, USD, EUR, BRL y más

🔒 Tú decides dónde viven tus datos
• Sin iniciar sesión: tus datos quedan solo en tu dispositivo (base local, funciona sin internet)
• Con Google: tus datos se respaldan en la nube y se sincronizan entre tus dispositivos
• Autenticación biométrica (huella digital / Face ID)
• Sin publicidad ni rastreadores

☁️ Sincronización y eventos compartidos (con Google)
• Usa tus eventos en otro teléfono o en la web
• Comparte un evento con un código QR (solo lectura o edición)

🎨 Experiencia de usuario
• Modo claro y oscuro automático
• Disponible en Español, Inglés y Portugués
• Interfaz limpia y optimizada para móvil

📤 Exportación
• Exportá tus datos cuando los necesites

SplitSmart es ideal para viajeros, compañeros de piso, grupos de amigos o cualquier situación donde haya gastos compartidos. Rápida, confiable y sin publicidad.
```

**Inglés:**
```
SplitSmart is the smartest and safest way to manage shared expenses with friends, family, or coworkers.

Going on a trip? Sharing a dinner? Living with roommates? SplitSmart lets you track every expense, see who owes what, and settle up easily — all from your phone. It works offline, and you can optionally sign in with Google to back up and sync your data.

✨ KEY FEATURES

💰 Expense splitting
• Log expenses and split them automatically among participants
• Exclude specific people from individual expenses
• See who owes what in real time

👥 Participant management
• Permanent friends and temporary participants per event
• Clear, detailed individual balances

📋 Events & groups
• Organize expenses by events: trips, dinners, shared living
• Event states: active, completed, archived
• Attach receipt photos to each expense

💱 Multi-currency
• Support for ARS, USD, EUR, BRL and more

📤 Sharing
• Send the summary, the detail or the event tasks on WhatsApp
• Let whoever gets paid know when you mark a payment
• Turn event tasks into expenses

🔒 You decide where your data lives
• Not signed in: your data stays only on your device (local database, works offline)
• Signed in with Google: your data is backed up to the cloud and synced across your devices
• Biometric authentication (fingerprint / Face ID)
• No ads, no trackers

☁️ Sync & shared events (with Google)
• Use your events on another phone or on the web
• Share an event with a QR code (read-only or edit)

🎨 User experience
• Automatic light and dark mode
• Available in Spanish, English, and Portuguese
• Clean, mobile-optimized interface

📤 Export
• Export your data whenever you need it

SplitSmart is ideal for travelers, roommates, friend groups, or any situation involving shared expenses. Fast, reliable, and ad-free.
```

---

## 3. Configuración de contenido (Obligatorio)

### Política de privacidad
- **Estado:** ✅ Redactada en `docs/privacy-policy.html` (actualizada 30/11/2026: eliminación de cuenta en la app y copias de seguridad de Android). ⚠️ Falta publicarla.
- **Dónde alojarla (gratis):** GitHub Pages sobre la carpeta `docs/` (repo Settings → Pages → Branch `main`, carpeta `/docs`).
- **URL esperada (verificar que abra antes de cargarla en Play Console):** `https://cbalucas.github.io/SplitSmart-APP/privacy-policy.html`
- **URL de eliminación de cuenta (campo "Eliminación de datos" de Data Safety):** `https://cbalucas.github.io/SplitSmart-APP/delete-account.html`

**Modelo de datos de la app:** sin iniciar sesión con Google los datos quedan solo en el dispositivo; con Google se sincronizan con la nube (Supabase). La política y el formulario de Seguridad de los datos deben decir exactamente esto.

### Seguridad de los datos (Data Safety) — respuestas a cargar
| Pregunta | Respuesta |
|---|---|
| ¿Recopila o comparte datos del usuario? | **Sí** (solo si el usuario inicia sesión con Google) |
| ¿Datos cifrados en tránsito? | **Sí** (HTTPS) |
| ¿El usuario puede pedir que se eliminen sus datos? | **Sí** (ver "Eliminación de cuenta") |
| ¿Se comparten datos con terceros? | **No** (Supabase y Google actúan como proveedores de servicio) |

| Tipo de dato | Recopilado | Finalidad | Opcional |
|---|---|---|---|
| Nombre | Sí | Funcionalidad de la app, cuenta | Sí (solo con Google) |
| Dirección de email | Sí | Cuenta, funcionalidad | Sí (solo con Google) |
| ID de usuario | Sí | Cuenta | Sí |
| Fotos (comprobantes, avatar) | Sí | Funcionalidad de la app | Sí |
| Otro contenido del usuario (eventos, gastos, participantes) | Sí | Funcionalidad de la app, respaldo | Sí |
| Datos de contacto de terceros (teléfono, alias/CBU de participantes) | Sí | Funcionalidad de la app | Sí |
| Ubicación, contactos, mensajes, audio, analíticas, publicidad | **No** | — | — |

### Eliminación de cuenta (obligatorio si hay creación de cuentas)
- **Dentro de la app:** ✅ implementado (Perfil → Datos y respaldo → *Eliminar mi cuenta*). Llama a la Edge Function `delete-account`, que borra datos, fotos de comprobantes y el usuario de auth, y después limpia la base local.
- **URL web para solicitar la eliminación:** `docs/delete-account.html` (ver arriba). Alternativa por email: cbalucas@gmail.com.
- **Antes de publicar, en Supabase:** ejecutar `supabase/11-delete-account.sql` y desplegar la función (`supabase functions deploy delete-account`). Sin esto el botón falla.

**Permisos reales:** `CAMERA` (comprobantes y escaneo de QR), `USE_BIOMETRIC`/`USE_FINGERPRINT` (acceso local), `INTERNET` (sincronización y chequeo de versión). Se bloquean `RECORD_AUDIO`, `SYSTEM_ALERT_WINDOW` y `READ/WRITE_EXTERNAL_STORAGE`.

---

### Clasificación de contenido (cuestionario IARC)
Respuestas para el cuestionario de Google Play:

| Pregunta | Respuesta |
|---|---|
| ¿Violencia? | No |
| ¿Lenguaje inapropiado? | No |
| ¿Contenido sexual? | No |
| ¿Drogas o alcohol? | No |
| ¿Juego de azar simulado? | No |
| ¿Compras dentro de la app? | No |
| ¿Interacción con usuarios? | Compartir eventos por QR/código (sin chat ni red social) |
| **Clasificación esperada** | **PEGI 3 / Everyone** |

---

### Público objetivo
- **Audiencia:** Adultos (18+) / Todos los públicos
- **No dirigida a niños** (menores de 13 años)
- Marcar: **"No, esta app no está dirigida a niños"**

---

### Acceso a la aplicación
- **¿Requiere login para probarla?** No es obligatorio: existe un **usuario DEMO** local.
- **Instrucciones para el revisor de Google:**
  ```
  La aplicación incluye un modo DEMO accesible desde la pantalla de login (botón "Usar cuenta DEMO").
  Credenciales, si se solicitan: usuario "Demo" / contraseña "demo123456".
  El usuario DEMO funciona 100% offline: sus datos quedan solo en el dispositivo y nunca se sincronizan.
  El inicio de sesión con Google (opcional) activa el respaldo y la sincronización en la nube.
  ```

---

## 4. Assets visuales necesarios

| Asset | Tamaño | Estado |
|---|---|---|
| Ícono de la app | 512 x 512 px (PNG) | ✅ `assets/splitsmart/icon.png` |
| Ícono adaptativo (fondo) | 1024 x 500 px | ✅ `assets/splitsmart/adaptive-icon.png` |
| Capturas de teléfono (mínimo 2) | 9:16 (opcional horizontal 16:9) | ⚠️ Pendiente |
| Capturas de plegables (3) — obligatorias desde abril de 2027 | pantalla interior 1:1 y 4:3, y exterior 10:16 | ⚠️ Pendiente (se pueden tomar con el emulador de foldables) |
| Gráfico de función (Feature Graphic) | 1024 x 500 px | ⚠️ Pendiente |

---

## 5. Consejos antes de publicar

- **Usar Prueba Interna primero:** Subir el AAB a "Prueba interna" en Play Console y enviárselo a amigos para validar que todo funcione antes del lanzamiento público.
- **Derechos de autor:** La app usa solo íconos y recursos propios. No usa imágenes de terceros ni marcas registradas externas.
- **Versión a subir:** ver `app.json` (`expo.version` / `android.versionCode`). Hoy: 2.1.0 (versionCode 37), lista para generar el AAB. Generar con `build-aab.ps1`.
- **Keystore:** Guardar backup del archivo `android/app/splitsmart-release-key.keystore` en un lugar seguro (nube/email). Sin él no se pueden publicar actualizaciones.

---

## 5 bis. Novedades de políticas de Google (noviembre 2026) — a seguir

| Fecha | Qué exige | Estado en SplitSmart |
|---|---|---|
| 30/09/2026 | Registrar el paquete en la verificación de desarrolladores de Android (Play Console) | ⚠️ Verificar en la página principal de Play Console |
| Abril 2027 | **Calidad adaptativa Tier 3**: sin letterboxing, estado conservado al rotar/plegar/redimensionar, multi-ventana. Apps nuevas y actualizaciones | ❌ La app está bloqueada en vertical (`orientation: portrait` y `screenOrientation="portrait"`). Requiere trabajo |
| Abril 2027 | 3 capturas de plegables + 2 de teléfono al enviar | ⚠️ Pendiente |
| Agosto 2027 | `targetSdk 37` (Android 17); desaparecen las exclusiones de orientación/redimensionado | ⚠️ Hoy 36; actualizar al subir de SDK de Expo |
| 27/01/2027 y 25/08/2027 | Permisos de contactos, ubicación, SMS, red local | ✅ No aplica (la app no los usa) |

Fuentes: blog "Google Play adaptive quality standards" (18/11/2026) y la tabla de cambios de políticas de Play Console.

---

## 6. Links útiles

| Recurso | URL |
|---|---|
| Google Play Console | https://play.google.com/console |
| App Privacy Policy Generator | https://app-privacy-policy-generator.nisrulz.com/ |
| Google Sites (alojar política gratis) | https://sites.google.com |
| Guía oficial de publicación | https://support.google.com/googleplay/android-developer/answer/9859152 |
| Requisitos de calidad de Play Store | https://developer.android.com/docs/quality-guidelines/core-app-quality |


---

## Novedades de la versión 2.1.4 (máx. 250 caracteres por idioma)

**Español (es-419):**
```
Versión 2.1.4: apodos para tus amigos, chat avanzado que entiende frases libres, gráficos y estadísticas en Perfil, tipo de evento automático, ciudad y país, y correcciones en actividades y sincronización.
```

**English (en-US):**
```
Version 2.1.4: nicknames for your friends, an advanced chat that understands free text, charts and stats in Profile, automatic event type, city and country, and fixes for activities and sync.
```

**Português (pt-BR):**
```
Versão 2.1.4: apelidos para seus amigos, chat avançado que entende frases livres, gráficos e estatísticas no Perfil, tipo de evento automático, cidade e país, e correções em atividades e sincronização.
```

---

## Novedades de la versión 2.1.0 (máx. 250 caracteres por idioma)

**Español (es-419):**
```
Versión 2.1: diseño nuevo en toda la app, compartir renovado por WhatsApp, aviso de pago a quien cobra, teléfonos con país, actividades que se cargan como gastos y varias correcciones.
```

**English (en-US):**
```
Version 2.1: a new design across the app, better WhatsApp sharing, payment notices, phone numbers with country picker, activities you can add as expenses and several fixes.
```

**Português (pt-BR):**
```
Versão 2.1: novo design em todo o app, compartilhamento melhorado no WhatsApp, aviso de pagamento, telefones com país, atividades que viram despesas e várias correções.
```

---

## Novedades de la versión 2.0.1 (máx. 250 caracteres por idioma)

**Español (es-419):**
```
Versión 2.0: eliminá tu cuenta desde la app, cierre automático por inactividad, eventos Express en tu moneda preferida, pagos visibles en eventos cerrados, menú del evento más claro y mejor contraste en modo oscuro.
```

**English (en-US):**
```
Version 2.0: delete your account from the app, auto-logout on inactivity, Express events in your preferred currency, paid settlements visible in closed events, clearer event menu and better dark-mode contrast.
```

**Português (pt-BR):**
```
Versão 2.0: exclua sua conta pelo app, logout automático por inatividade, eventos Express na sua moeda preferida, pagamentos visíveis em eventos encerrados, menu do evento mais claro e melhor contraste no modo escuro.
```

---

## Novedades de la versión 2.0.2 (máx. 250 caracteres por idioma)

**Español (es-419):**
```
Versión 2.0.2: vinculá tu cuenta local con Google, acciones del evento reordenadas con menú Compartir, nuevo ícono con fondo transparente, mejor contraste de colores y aviso de nueva versión corregido.
```

**English (en-US):**
```
Version 2.0.2: link your local account to Google, event actions reorganized with a Share menu, new icon with transparent background, better color contrast and a fixed new-version notice.
```

**Português (pt-BR):**
```
Versão 2.0.2: vincule sua conta local ao Google, ações do evento reorganizadas com menu Compartilhar, novo ícone com fundo transparente, melhor contraste de cores e aviso de nova versão corrigido.
```

---

## Novedades de la versión 2.0.3 (máx. 250 caracteres por idioma)

**Español (es-419):**
```
Versión 2.0.3: pantalla de inicio sin fondo azul (se adapta al modo claro u oscuro) y un violeta más vivo y con mejor contraste en toda la app.
```

**English (en-US):**
```
Version 2.0.3: splash screen without the blue background (adapts to light or dark mode) and a more vivid violet with better contrast across the app.
```

**Português (pt-BR):**
```
Versão 2.0.3: tela de abertura sem fundo azul (adapta-se ao modo claro ou escuro) e um violeta mais vivo e com melhor contraste em todo o app.
```

---

## Novedades de la versión 2.0.4 (máx. 250 caracteres por idioma)

**Español (es-419):**
```
Versión 2.0.4: corregimos participantes que desaparecían al sincronizar, actualizamos el tour, la privacidad y los términos, y completamos las traducciones.
```

**English (en-US):**
```
Version 2.0.4: fixed participants disappearing on sync, updated the guided tour, privacy policy and terms, and completed the translations.
```

**Português (pt-BR):**
```
Versão 2.0.4: corrigimos participantes que sumiam ao sincronizar, atualizamos o tour, a privacidade e os termos, e completamos as traduções.
```
