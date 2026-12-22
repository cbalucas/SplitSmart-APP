# Historial de versiones — SplitSmart

---

## [2.1.4] — 22 de diciembre de 2026

### 🚀 Novedades
- **Inicio con resumen**: al abrir la app ves cuánto te deben y cuánto debés, tus eventos activos, los pagos pendientes de eventos bloqueados o cerrados con aviso por WhatsApp, promedios, un gráfico a elección y accesos rápidos. Podés abrir directo en Mis eventos si lo preferís.
- **Apodos**: tus amigos pueden tener un apodo opcional. Se ve como «Apodo (Nombre)» en toda la app, se busca por nombre o por apodo, alcanza con cargar uno de los dos y la app avisa si se parece a otra persona.
- **Chat avanzado**: entiende frases libres, como «Asado el sábado con Ana, Nacho y Carlos» o «Cena 15.000 pagó Ana sin Beto ayer», y pregunta solo lo que falta.
- **Gráficos y estadísticas**: en Perfil → Datos ves récords y hábitos, el top 10 de quién está más veces en tus eventos, el reparto por categoría y promedios.
- **Unirme a un evento**: una sola opción para escanear el QR o ingresar el código.
- **Quiénes ingresaron**: el creador del evento ve qué participantes ya entraron con un código.
- **Ciudad y país**: el evento tiene campos aparte para ciudad y país.
- **Tipo de evento automático**: se sugiere según el nombre y lo podés cambiar.
- **Listas ordenadas**: participantes y amigos van de la A a la Z.

### ✨ Mejoras
- **Eventos**: se pueden eliminar aunque tengan participantes; solo los gastos lo impiden.
- **Interruptores**: usan los colores del tema, claro u oscuro, en toda la app.
- **Guía de errores**: nueva categoría «Conexión» y cada error indica con ícono y color si es correcto, advertencia o error.
- **Gastos**: el ícono de «No hay gastos» se ve mejor.

### 🔧 Correcciones
- **Organización**: el comentario de la actividad ya no queda tapado por el teclado.
- **Organización**: las actividades ya no desaparecen al sincronizar y borrarlas o quitar un responsable llega a la nube.

### 🛠️ Desarrollo
- Planes y límites del plan gratis: siguen detrás de las opciones de desarrollador.

### 🔢 Versiones
- **versionCode**: 40 → 41
- **versionName**: `"2.1.3"` → `"2.1.4"`

---

## [2.1.3] — 21 de diciembre de 2026

### ✨ Mejoras
- **Estadísticas de datos**: muestran tus eventos, gastos, amigos y eventos por mes.

### 🔧 Correcciones
- **Sincronización**: un evento que ya no está en la nube, o sin permiso para editar, no frena más la subida de los demás.
- **Ventanas emergentes**: la barra de desplazamiento ya no tapa los números.

### 🛠️ Desarrollo
- Las estadísticas de la base de datos local, con registros por tabla, pasan a Perfil → Desarrollo.

### 🔢 Versiones
- **versionCode**: 39 → 40
- **versionName**: `"2.1.2"` → `"2.1.3"`

---

## [2.1.2] — 17 de diciembre de 2026

### 🚀 Novedades
- **Códigos para compartir**: cada evento conserva su código; lo ves con su QR desde la tarjeta o desde Compartir → Visualizar QR.
- **Dejar de compartir**: anulás el código de vista, el de edición o los dos.
- **Ubicación**: se toca para abrir Google Maps y podés pegar un enlace de Maps.

### ✨ Mejoras
- **Inicio**: la tarjeta indica si el evento tiene código para compartir.
- **WhatsApp**: el mensaje de actividades es más compacto, con los responsables en el mismo renglón.

### 🔧 Correcciones
- **Cuenta de Google**: al tocar el avatar entra y sincroniza igual que con "Continuar con Google".
- **Sincronización**: un participante vinculado a una cuenta que ya no existe no frena más la subida.
- **Web**: se pueden compartir los eventos creados o editados desde la web.
- **Editar evento**: al borrar la ubicación o la descripción, ahora queda borrada.

### 🛠️ Desarrollo
- Los scripts de build preguntan PROD o DEV y verifican qué base quedó en el archivo; `build-apk-dev.ps1` compila siempre contra DEV.

### 🔢 Versiones
- **versionCode**: 38 → 39
- **versionName**: `"2.1.1"` → `"2.1.2"`

---

## [2.1.1] — 17 de diciembre de 2026

### 🚀 Novedades
- **Íconos de temporada**: el ícono de la app cambia en Navidad y Año Nuevo.

### ✨ Mejoras
- **Ventanas del perfil**: todas tienen el diseño nuevo, incluidas las de moneda e idioma.
- **Versiones**: se abren tocando la versión en el perfil y se agrupan por año.
- **Splitty**: se ve más grande y aparece en más lugares.
- **Gastos**: el ícono sale del título y la categoría automática usa la misma regla.
- **Perfil**: se muestra el alias o CBU, con íconos en email, teléfono y alias.
- **Participantes**: el ícono de "Pagó" va en rojo.

### 🔧 Correcciones
- **Cuenta de Google**: al entrar tocando el avatar, ahora también sincroniza.
- **WhatsApp**: el detalle muestra a todos los que pagaron un gasto y cuánto puso cada uno.
- **Importar datos**: se conservan dependientes, gastos con varios pagadores, moneda original, comentario de cierre, eventos compartidos y el vínculo de tus amigos; y se puede elegir el archivo aunque el teléfono no lo reconozca.
- **Amigo propio**: si ya existía con tu email, se vincula en vez de dar error.
- **Web**: exportar descarga el archivo; importar queda deshabilitado porque borraba datos.

### 🛠️ Desarrollo
- `npm start`, `web` y `android` arrancan contra DEV; `build-aab.ps1` restaura `NODE_ENV`.
- App DEV con nombre e ícono propios; `build-apk-dev.ps1` pregunta antes de hacer la copia.

### 🔢 Versiones
- **versionCode**: 37 → 38
- **versionName**: `"2.1.0"` → `"2.1.1"`

---

## [2.1.0] — 16 de diciembre de 2026

### 🚀 Novedades
- **Diseño nuevo**: toda la app se renovó, más clara y fácil de usar, con nuevos tours guiados.
- **Compartir**: elegís qué mandar por WhatsApp (resumen, detalle u organización), en tu idioma y con los links de pago tocables.
- **Organización**: las actividades tienen ícono y se pueden cargar como gastos en un paso.
- **Aviso de pago**: al marcar un pago podés avisarle por WhatsApp a quien cobra (se activa en Perfil).
- **Teléfonos**: ahora elegís el país por bandera o nombre.
- **Plantillas de actividades**: se comparten entre la app y la web.

### ✨ Mejoras
- **Gastos**: filtro por nombre cuando son muchos participantes y las tarjetas muestran quién no participa; la categoría se elige sola según el título.
- **Participantes**: cada tarjeta muestra lo que gastó y lo que le toca a cada uno, lo que ya pagó o cobró y el detalle de sus dependientes.
- **Perfil**: las preferencias son botones más claros.
- **Inicio de sesión**: al tocar el avatar de tu cuenta se inicia sesión, igual que con el botón.

### 🔧 Correcciones
- **Amigos que no aparecían**: en cuentas locales vinculadas con la nube.
- **Montos**: la coma o el punto son el decimal (antes "12,5" se guardaba como 125).
- **Varios pagadores**: se puede guardar con uno solo y se conserva la selección.
- **Alta y edición de evento**: el botón atrás avisa antes de perder datos.
- **Modo oscuro**: se leen los grises de botones, eventos cerrados y menú.

### 🔢 Versiones
- **versionCode**: 36 → 37
- **versionName**: `"2.0.4"` → `"2.1.0"`

---

## [2.0.4] — 14 de diciembre de 2026

### 🔧 Correcciones
- **Participantes que desaparecían**: los participantes agregados a un evento ya no se borran al sincronizar antes de haberse subido, ni cuando falla la subida.
- **Participantes quitados que reaparecían**: agregar o quitar participantes ahora se sincroniza enseguida.
- **Montos repartidos**: al agregar o quitar participantes, los gastos recalculados ahora se suben a la nube.
- **Descargas con error**: si falla una consulta a la nube, la sincronización se cancela sin borrar datos del dispositivo.

### ✨ Mejoras
- **Tour guiado**: textos actualizados con las funciones actuales y nuevo paso de Preferencias en el perfil.
- **Acerca de**: características y especificaciones al día, ahora también en portugués.
- **Privacidad y términos**: ahora explican qué datos quedan en el dispositivo y cuáles se sincronizan al usar Google.
- **Idiomas**: se completaron los textos que aparecían en español en inglés y portugués.
- **Próximamente**: se quitó "Compartir Evento", que ya está disponible.

---

## [2.0.3] — 3 de diciembre de 2026

### 🔧 Correcciones
- **Pantalla de inicio (splash)**: se quitó el fondo azul; ahora usa el fondo de la app (claro u oscuro, según el teléfono) con el logo transparente.
- **Color violeta**: un único violeta del tema, más vivo y distinto del azul, con mejor contraste en modo claro y oscuro (Invitar QR, rol editor, menús, escáner, perfil y eventos archivados).

---

## [2.0.2] — 3 de diciembre de 2026

### ✨ Novedades
- **Vincular tu cuenta local con Google**: si entrás con Google y no hay una cuenta local con el mismo email, la app te pregunta si querés vincularla con una cuenta local. Elegís cuál, confirmás su contraseña y se unifican: conservás tus eventos y amigos y se suben a la nube.
- **Acciones del evento reordenadas**: tres botones (Compartir, Bloquear y Cerrar). "Compartir" abre un menú con Resumen, Detalle, Invitar QR y Organización.

### 🔧 Correcciones
- **Ícono de la app**: fondo transparente y solo la "S" (antes tenía fondo azul y el logo recortado).
- **Aviso de nueva versión**: ahora se compara con Play Store y con el archivo de versiones y se usa la más nueva, para que el aviso salga siempre.
- **Colores**: más contraste del lila y del violeta (etiqueta de conversión de moneda, Invitar QR, rol editor) en modo claro y oscuro.
- **Cuenta local con el mismo email que Google**: ahora se enlaza correctamente a tu cuenta en la nube.

### ⚙️ Interno
- Optimización de código (R8) en el build de release, entorno de desarrollo separado de producción y etiqueta DEV/PROD en pruebas.

---

## [2.0.1] — 30 de noviembre de 2026

### ✨ Novedades
- **Eliminar mi cuenta**: desde Perfil → Datos y respaldo podés borrar tu cuenta y todos tus datos (en el dispositivo y en la nube).
- **Unirse a un evento con progreso**: al escanear un QR o ingresar un código se muestra paso a paso qué se está importando y el error exacto si algo falla.
- **Compartir el evento completo**: ahora viajan también los pagadores múltiples, las liquidaciones, la consolidación, las actividades de Organización y la moneda.
- **Compartir exige evento sincronizado**: antes de generar el QR se sincroniza y se verifica que todo esté en la nube.
- **Verificador de integridad**: detecta datos huérfanos, referencias rotas, duplicados y descuadres, y ofrece repararlos. Está en Perfil → Datos y respaldo y se ejecuta solo tras importar.
- **Comprobantes en la nube**: las fotos de comprobantes se suben al sincronizar y se ven en todos tus dispositivos.

### 🔧 Problemas resueltos
- La importación de un evento compartido ya no deja eventos a medias ni falla por duplicados al reintentar.
- Importación más tolerante: si faltan pagadores o participantes en el evento recibido, se reemplazan en lugar de fallar.
- Importar tu propio QR ya no te convierte en "visualizador" de tu propio evento.
- La sincronización ya no pisa el comprobante local con datos vacíos o de otro celular.
- Errores de compartir e importar traducidos a español, inglés y portugués, con el detalle real del problema.
- **Cierre automático de sesión**: la opción "Cierre Aut." de Perfil (5, 15 o 30 minutos) ahora funciona: cierra la sesión tras la inactividad, también si la app estuvo en segundo plano. Por defecto está en "Nunca", y con esta versión se reinicia a "Nunca" una sola vez para que nadie quede con un valor viejo.
- **Splitty Express** ahora crea el evento y los gastos en tu moneda preferida del perfil (antes siempre en ARS).
- **Pagos realizados en eventos cerrados**: la lista de liquidaciones pagadas (con sus comprobantes) ya se puede ver cuando el evento está cerrado.
- **Menú del evento** (Resumen, Participantes, Gastos, Organización): ya no se desborda en pantallas angostas ni en portugués.

---

## [2.0.0] — noviembre de 2026

### ✨ Novedades
- **Contraseñas protegidas**: las contraseñas locales ahora se guardan con hash (PBKDF2-SHA256) y no en texto plano. Las cuentas existentes se migran solas en el próximo inicio de sesión correcto.
- **Bloqueo temporal por intentos fallidos**: tras 5 contraseñas incorrectas seguidas la cuenta se bloquea 30 segundos, con cuenta regresiva en pantalla.
- **Sincronización más clara y confiable**: la app muestra el motivo del error (sin conexión, sesión vencida, sin permiso, etc.), reintenta sola con espera creciente y permite "Reintentar ahora". Se agregan los avisos "Cambios sin enviar" / "Enviando cambios…" y "Última sync: hace X min" en Perfil.
- **Actualizaciones remotas más rápidas**: chequeo cada 60 s y al volver a la pestaña web; también se detectan cambios en participantes y actividades hechos desde otro dispositivo.
- **Sync web más rápida**: consultas en paralelo y envío de cambios agrupado.

### 🔧 Problemas resueltos
- **"Yo" duplicado al entrar desde otro dispositivo**: tu participante propio ya no se crea dos veces al iniciar sesión en la web y luego en la app (o al revés).
- **Lo borrado reaparecía**: la web ya no vuelve a subir gastos, participantes o membresías que habías borrado desde la app.
- **Participante que no se subía** por un identificador inválido en cuentas creadas con el registro local.
- **Evento compartido por QR incompleto**: ahora se reintenta el alta como colaborador en cada sincronización, así el evento recibe todas las actualizaciones.
- **Rol "solo lectura" (QR)**: ya no puede marcar pagos ni editar actividades (esos cambios nunca se reflejaban).
- **Chequeo de nueva versión** que no funcionaba.
- **Destello azul con "OK"** al cerrar cualquier alerta.
- La web podía pisar cambios más recientes de la nube; ahora no.
- Vinculación de cuenta en web, textos faltantes en inglés/portugués y detalles menores de estilo.

### ✨ Mejoras
- **Login**: "Iniciar Sesión" y "Continuar con Google" en la misma línea; el botón de huella pasa a su propia fila.
- Código sin errores de tipado y documentación del proyecto actualizada.

---

## [1.10.5] — 25 de agosto de 2026

### 🔧 Problemas resueltos
- Correcciones en Perfil relacionadas con la cuenta y la sincronización.
- Al iniciar sesión se completan los datos de la cuenta vinculada a la nube.

---

## [1.10.0 – 1.10.4] — junio a agosto de 2026

> Entrada consolidada: estas versiones no se registraron una por una.

### ✨ Novedades
- **Sincronización con la nube (Supabase)**: tus eventos, participantes, gastos y liquidaciones se respaldan y se sincronizan entre dispositivos (app y web). Incluye inicio de sesión con Google e indicador de estado de sincronización.
- **Invitación por QR**: compartí un evento con un código QR para que otras personas lo vean (solo lectura) o lo editen junto con vos.
- **Actividades dentro de un evento**: creación, asignación de participantes y descripción.
- **Resolución de conflictos**: gana siempre el cambio más reciente al sincronizar.

### 🔧 Problemas resueltos
- Varias correcciones en la carga de gastos, el detalle de eventos y la sincronización de participantes compartidos.

---

## [1.9.1] — 27 de abril de 2026

### ✨ Novedades
- **Modo ayuda mejorado en Evento Express**: después de leer la respuesta a tu pregunta, aparecen botones para ver más opciones, volver al menú principal o salir. Ya no hace falta adivinar qué hacer después de consultar la ayuda.

### ✨ Mejoras
- El botón "Salir" en Evento Express cambió a color naranja para que sea más fácil de distinguir del resto de las opciones.
- Al agregar un amigo o participante con un nombre muy corto (menos de 2 letras), la app ahora bloquea el guardado y te lo avisa en el momento.

---

## [1.9.0] — 19 de abril de 2026

### ✨ Novedades
- **Tours guiados en toda la app**: agregamos recorridos interactivos paso a paso en las principales pantallas. La primera vez que entrás a una sección, podés activar el tour tocando el ícono `?` y te explicamos qué hace cada parte de la pantalla. Disponible en Inicio, Detalle de Evento, Cargar Gasto, Crear Evento, Amigos, Perfil, Agregar Participantes y Registro de cuenta.

### 🔧 Problemas resueltos
- El resaltado del tour a veces se cortaba en el borde de la pantalla. Ahora se ve completo.
- En algunos pasos del tour el globo de texto aparecía y desaparecía bruscamente. Se corrigió para que la transición sea suave.
- En la pantalla de Cargar Gasto, el globo del tour quedaba fuera de la pantalla al avanzar entre pasos. Ahora siempre se muestra en el lugar correcto.

---

## [1.8.0] — 15 de abril de 2026

### ✨ Novedades
- **Cerrar sesión desde cualquier pantalla**: ahora el menú del engranaje (⋮) en la esquina superior de todas las pantallas incluye la opción "Cerrar sesión".
- **Seleccionar todo de un toque**: en los modos de selección de gastos y participantes, aparece un casillero "Todos" para marcar o desmarcar todo con un solo tap.
- **Sistema de estados para eventos** — los eventos ahora tienen 3 estados:
  - 🟢 **Activo**: podés editar todo (gastos, participantes, pagos).
  - 🔒 **Bloqueado**: solo podés registrar o deshacer pagos. Los gastos y participantes quedan fijos.
  - 📁 **Cerrado**: el evento queda en solo lectura, sin posibilidad de modificar nada.
  - Podés cambiar el estado desde el detalle del evento.
- **Deshacer pagos múltiples**: desde la sección de "Liquidaciones Pagadas" podés seleccionar varios pagos a la vez y deshacerlos juntos.

### 🔧 Problemas resueltos
- Al seleccionar todos los pagos para deshacer, a veces uno quedaba sin procesar. Corregido.
- Al bloquear un evento, los botones de agregar gastos y participantes seguían activos. Ahora se deshabilitan correctamente.
- El filtro "Bloqueados" en el Inicio no mostraba los eventos correspondientes. Solucionado.
- Algunos textos del menú de inicio aparecían sin color o sin formato. Corregido.

---

## [1.7.0] — 13 de abril de 2026

### ✨ Novedades
- **Participantes representados**: podés indicar que un participante lleva a otras personas con él (por ejemplo, su familia). Los balances y liquidaciones se calculan correctamente considerando a todos los representados.
  - Cada representado aparece debajo del participante principal en la lista, con su nombre y balance propio.
  - Si un participante tiene varios representados, la lista inicia colapsada y se puede expandir.
- **Ver quién puso cada parte en gastos con varios pagadores**: cuando un gasto fue pagado entre varias personas, podés tocar "Pagado por: X personas" en el detalle para ver el nombre y el monto de cada uno.

### 🔧 Problemas resueltos
- Los representados no se tenían en cuenta al calcular las liquidaciones del evento. Ahora el balance del participante principal incluye a todos sus representados.
- Al crear dos veces un representado con el mismo nombre, se generaba un conflicto. Ahora se evita automáticamente.

### ✨ Mejoras
- Los representados se muestran visualmente diferenciados (indentados y con color distinto) tanto al cargar un gasto como en el detalle.
- Al compartir el resumen del evento por WhatsApp, los representados aparecen en una sección separada para mayor claridad.

---

## [1.6.0] — 10 de abril de 2026

### ✨ Novedades
- **Calculadora integrada al cargar gastos**: al lado del campo de monto aparece un botón 🧮 que abre una calculadora. Podés sumar, restar, multiplicar y dividir antes de confirmar el importe. Muy útil para calcular tu parte de una factura o dividir un total rápidamente.

### 🔧 Problemas resueltos
- Al usar la calculadora con números decimales (como $15,75), el monto llegaba sin los centavos. Corregido.
- Algunas secciones de la pantalla de Perfil mostraban texto interno en lugar del contenido real. Solucionado.

---

## [1.5.0] — 8 de abril de 2026

### ✨ Novedades
- **Validación de nombre en tiempo real al agregar amigos o participantes**: mientras escribís el nombre, la app te avisa al instante si ya existe uno igual. El campo muestra un ✅ verde si está disponible o un ❌ rojo con el mensaje correspondiente.
- **Detectar amigos duplicados al convertir un participante temporal**: si intentás convertir un participante en amigo y ya existe uno con el mismo nombre, la app te lo indica y te da la opción de reemplazarlo por el amigo existente, sin perder el historial del evento.
- **Eliminar varios participantes o gastos a la vez**: en las pestañas correspondientes, tocando el ícono de basurero podés seleccionar múltiples elementos y eliminarlos con una sola confirmación.
- **Sección de liquidaciones pagadas en el resumen del evento**: el resumen ahora muestra una lista separada con todos los pagos ya confirmados, incluyendo la fecha y el comprobante si fue adjuntado.
- **Encabezados fijos en el detalle del evento**: los botones de acción y la barra de título quedan visibles aunque hagas scroll hacia abajo.
- **Gastos pagados entre varias personas**: al cargar un gasto, podés indicar que fue pagado entre varios participantes. Cada uno ingresa su monto y la app verifica que sumen correctamente.

### 🔧 Problemas resueltos
- Al quitar un amigo de un evento donde era el único, la app lo borraba también de la lista global de amigos. Corregido: los amigos solo se eliminan del evento, no de la app.
- El total pagado por cada participante no se calculaba bien cuando el gasto tenía varios pagadores. Ahora es exacto.

---

## [1.4.10] — 6 de abril de 2026

### 🔧 Problemas resueltos
- Al tocar el selector de idioma desde el menú de opciones, el panel no se abría. Solucionado.
- Algunos textos de la pantalla de Perfil aparecían como código interno en lugar de texto legible. Corregido.

---

## [1.4.9] — 6 de abril de 2026

### 🔧 Problemas resueltos
- Al confirmar una liquidación, el monto real pendiente no se mostraba correctamente cuando había deudas condonadas. Ahora se muestra el monto tachado y el importe efectivo a pagar.
- Cuando una deuda fue resuelta por consolidación, aparece una sección separada en el resumen indicando cuáles deudas se cerraron automáticamente, sin necesidad de pago.

---

## [1.4.8] — 6 de abril de 2026

### 🔧 Problemas resueltos
- El contador de liquidaciones en la pantalla de inicio nunca llegaba al 100% cuando había condonaciones activas. Corregido.
- El balance de cada participante no se actualizaba al confirmar pagos. Ahora se refleja en tiempo real.
- Participantes cuya deuda fue condonada seguían apareciendo en rojo. Ahora el balance es correcto.

### ✨ Mejoras
- En la card de cada participante se muestra por separado cuánto pagó en gastos (💰) y cuánto le corresponde aportar (💵), para entender el balance de un vistazo.
- Si la deuda de un participante fue pagada por otro o condonada, aparece un indicador naranja debajo de su nombre explicando la situación.

---

## [1.4.7] — 2 de abril de 2026

### 🔧 Problemas resueltos
- El modal de cambio de contraseña fue mejorado: ahora pide la contraseña actual, muestra en tiempo real qué tan segura es la nueva y requiere que las dos versiones nuevas coincidan antes de habilitar el botón de confirmar.
- La validación de teléfono y email ahora funciona en tiempo real en todos los formularios: si el formato no es correcto, lo indica inmediatamente.

### ✨ Mejoras
- Las secciones de la pantalla de Perfil (Seguridad, Preferencias, Privacidad, etc.) inician colapsadas y se pueden expandir individualmente.

---

## [1.4.6] — 31 de marzo de 2026

### ✨ Novedades
- **Logo de SplitSmart en la barra superior** de todas las pantallas (excepto el login).
- **Indicación visual de campos obligatorios**: al intentar guardar sin completar un campo requerido, el campo se resalta con un `*` rojo para que sea fácil de identificar. Implementado en todos los formularios.

### 🔧 Problemas resueltos
- El botón "Crear cuenta" en el registro quedaba tapado por el teclado. Ahora permanece visible siempre.
- El menú de opciones estaba desplazado visualmente. Reposicionado correctamente.

---

## [1.4.5] — 24 de marzo de 2026

### ✨ Mejoras
- Los mensajes de WhatsApp (Compartir Resumen y Compartir Evento) se ven más prolijos: con separadores visuales, nombres en cursiva y totales en negrita.
- Todos los mensajes compartidos incluyen al pie: *Realizado con SplitSmart.*

---

## [1.4.4] — 18 de marzo de 2026

### 🔧 Problemas resueltos
- El teclado tapaba los campos de formulario en varias pantallas (Login, Registro, Crear Evento, Cargar Gasto, Perfil, Amigos). Ahora el contenido se desplaza automáticamente para que todo sea accesible con el teclado abierto.

---

## [1.4.3] — 9 de marzo de 2026

### 🔧 Problemas resueltos
- La importación de datos fallaba completamente por un error interno. Solucionado.
- El botón "Archivar" en el popup de opciones del evento mostraba un código interno en lugar del texto correcto. Corregido.

---

## [1.4.2] — 8 de marzo de 2026

### 🔧 Problemas resueltos
- La app pedía permisos de almacenamiento innecesarios en Android. Eliminados; ahora usa el selector de fotos nativo del sistema.

---

## [1.4.1] — 8 de marzo de 2026

### 🔧 Problemas resueltos
- La app se cerraba abruptamente al intentar editar un participante temporal dentro de un evento. Corregido.
- Al abrir el modal de edición de un participante, los campos aparecían vacíos en lugar de mostrar los datos actuales. Solucionado.

---

## [1.4.0] — 4 de marzo de 2026

### ✨ Novedades
- **Toda la app disponible en español, inglés y portugués**: se completó la traducción de todos los textos, alertas y mensajes de error. Podés cambiar el idioma desde el Perfil en cualquier momento.

### 📄 Actualizaciones legales
- Política de Privacidad y Términos de Servicio actualizados y publicados en cumplimiento con los requisitos de Google Play.
- Textos de "Acerca de" y "Contactar Soporte" revisados con información precisa.

---

## [1.3.0] — 4 de marzo de 2026

### ✨ Novedades
- **Eliminar evento desde la pantalla de inicio**: si un evento no tiene participantes ni gastos, aparece un botón 🗑️ para eliminarlo directamente desde la card, sin entrar al detalle.
- **Contador de liquidaciones en cada evento**: las cards del inicio muestran cuántas liquidaciones fueron pagadas del total (ej: `⚖️ 2/5 liquidaciones`). El ícono es verde cuando todas están pagas y naranja si quedan pendientes.
- **Filtrar eventos por estado**: tocando las tarjetas de métricas (Activos / Completados / Archivados) en la pantalla de inicio se filtra la lista automáticamente. Tocá de nuevo para quitar el filtro.
- **Orden automático de eventos**: Activos primero, luego Completados y finalmente Archivados. Dentro de cada grupo, ordenados por fecha.

### 🔧 Problemas resueltos
- Al guardar los cambios de un evento, la app redirigía al inicio en lugar de volver al detalle. Corregido.
- La lista de eventos del inicio no se actualizaba al volver desde el detalle. Ahora se refresca automáticamente.

---

## [1.2.0] — 23 de diciembre de 2025

### ✨ Novedades
- **Inicio de sesión automático**: la app recuerda el último usuario que inició sesión. Al abrir la app, entrás directamente sin tener que escribir usuario y contraseña cada vez (configurable desde el Perfil).
- **Datos de ejemplo para la cuenta DEMO**: al usar la cuenta de demostración, la app carga eventos, gastos, participantes y liquidaciones de ejemplo para que puedas explorar todas las funciones sin cargar datos reales.
- **Historial de versiones en el Perfil**: desde la pantalla de Perfil podés ver el detalle de todos los cambios de cada versión de la app.

---

## [1.1.0] — 15 de diciembre de 2025

### ✨ Novedades
- **Liquidaciones en tiempo real**: al agregar o modificar un gasto, las liquidaciones se recalculan automáticamente sin necesidad de salir y volver a entrar al evento.
- **Nuevo botón de perfil en el inicio**: el avatar del usuario pasó a ser un botón grande y visible en la esquina inferior de la pantalla de inicio, desde donde podés acceder al perfil y cerrar sesión.
- **Visualización de contraseña al escribir**: en la pantalla de login aparece un ícono de ojo para mostrar u ocultar la contraseña mientras la escribís.
- **Login sin distinguir mayúsculas**: podés escribir tu usuario o email con cualquier combinación de mayúsculas y minúsculas; la app lo reconoce igual.

### 🔧 Problemas resueltos
- Las liquidaciones no se mostraban correctamente la primera vez que se cargaban gastos en un evento.
- Los íconos de la barra superior tenían problemas de contraste en algunos temas. Solucionado.

---

## [1.0.0] — 26 de noviembre de 2025

### 🎉 Lanzamiento inicial
- Creación y gestión de eventos compartidos (asados, viajes, salidas, etc.)
- Carga de gastos con división automática entre participantes
- Cálculo automático de liquidaciones (quién le debe a quién y cuánto)
- Lista de amigos reutilizables en distintos eventos
- Participantes permanentes (amigos guardados) y temporales por evento
- Registro de pagos con comprobante fotográfico opcional
- Compartir el resumen del evento por WhatsApp
- Pantalla de Perfil con configuración de moneda, idioma y acceso
- Soporte completo para español, inglés y portugués
