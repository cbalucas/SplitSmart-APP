# Planes de SplitSmart (propuesta)

**Hoy todo es gratis.** `PLANS_ENFORCED` está en `false` en `src/constants/plans.ts`, así que esta división no limita a nadie.

Criterio: es gratis todo lo necesario para dividir los gastos de una juntada. Es pago compartir (salvo el resumen por WhatsApp, que hace conocer la app), exportar e importar, lo que ahorra trabajo a quien organiza seguido y lo que genera costo de servidor (imágenes).

Unirse a un evento con un código que otra persona compartió queda gratis: el plan lo necesita quien comparte.

| Área | Función | Gratis | Pago |
|---|---|:---:|:---:|
| Eventos | Crear, editar, bloquear y archivar eventos | ✅ | ✅ |
| Eventos | Cantidad de eventos propios | Hasta 3 activos, 2 bloqueados y 30 cerrados | Sin límite |
| Eventos | Evento Express (Splitty) | ✅ | ✅ |
| Eventos | Ubicación con Google Maps | ✅ | ✅ |
| Participantes | Participantes, dependientes y amigos | ✅ | ✅ |
| Gastos | Cargar gastos con división en partes iguales, excluir participantes y categoría automática | ✅ | ✅ |
| Gastos | División por monto fijo o por porcentaje | — | ✅ |
| Gastos | Calculadora | — | ✅ |
| Gastos | Varios pagadores en un gasto | ✅ | ✅ |
| Gastos | Gastos en otra moneda con cotización | — | ✅ |
| Gastos | Fotos de comprobantes | — | ✅ |
| Liquidaciones | Calcular quién le debe a quién y marcar pagos | ✅ | ✅ |
| Liquidaciones | Consolidar pagos | — | ✅ |
| Liquidaciones | Comprobantes de pago | — | ✅ |
| Organización | Tareas con responsables y comentarios | ✅ | ✅ |
| Organización | Usar plantillas de tareas | ✅ | ✅ |
| Organización | Crear plantillas propias | — | ✅ |
| Organización | Convertir tareas en gastos | ✅ | ✅ |
| Compartir | Resumen por WhatsApp | ✅ | ✅ |
| Compartir | Detalle por WhatsApp | — | ✅ |
| Compartir | Organización por WhatsApp | — | ✅ |
| Compartir | Invitar con código de solo lectura | — | ✅ |
| Compartir | Invitar con código de edición | — | ✅ |
| Compartir | Ver quiénes ingresaron | — | ✅ |
| Cuenta y datos | Sincronización entre dispositivos | ✅ | ✅ |
| Cuenta y datos | Exportar e importar copias de seguridad | — | ✅ |
| Cuenta y datos | Ingreso con huella o rostro | ✅ | ✅ |
| Inicio | Resumen con saldos y pendientes | ✅ | ✅ |

## A decidir antes de cobrar
- Si la sincronización queda gratis. Es el principal costo, pero sin ella no funciona el compartir.
- Precio y modalidad (mensual, anual o pago único).

## Pasos cuando se decida activarlo
1. Poner `canUse()` en el punto de entrada de cada función paga, con un aviso que ofrezca el plan.
2. Guardar el plan del usuario en Supabase y validarlo también en la base (RLS), no solo en la app.
3. Integrar el cobro con Google Play Billing (obligatorio para funciones digitales en la app).
4. Definir qué pasa con lo que ya cargó quien queda en el plan gratis: debe poder seguir viéndolo.
5. Activar `PLANS_ENFORCED`.
