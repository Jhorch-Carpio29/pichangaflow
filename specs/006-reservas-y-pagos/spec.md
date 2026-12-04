# Feature Specification: Reservas y pagos

**Feature Branch**: `006-reservas-y-pagos`

**Created**: 2026-12-04

**Status**: Draft

**Input**: User description: "006 Reservas y pagos: el cliente ve la disponibilidad sin cuenta, separa un turno, paga con el QR de Yape o Plin y sube la captura; el cajero verifica el pago; el cliente administra sus reservas; todo se ve en vivo y nunca hay dos reservas en el mismo horario."

**Requisitos que cubre**: RF-RES-02, RF-RES-03, RF-RES-04, RF-RES-05, RF-RES-06, RF-RES-07, RF-RES-12, RF-PAG-01, RF-PAG-02, RF-PAG-03, RF-PAG-04, RF-PAG-06 (sin comprobante), RF-PAG-07 (registro), RF-CAJ-02, RF-CAJ-03, RF-NOT-01, RF-NOT-02, RF-NOT-05, RNF-REN-04 y el principio V de la constitución.

**Fuera de alcance**: reserva en mostrador y turno de caja (RF-CAJ-01, RF-CAJ-04, RF-CAJ-06, RF-CAJ-07: van con caja y tienda), pago con tarjeta (RF-PAG-05, solo en la demo), portal de complejos (RF-RES-01), clima (RF-RES-08), reservas semanales (RF-RES-09), lista de espera (RF-RES-10), calificaciones (RF-RES-11), campana, push y recordatorios (RF-NOT-03, RF-NOT-06, RF-NOT-07) e historial de todos los complejos (RF-CLI-02).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Ver la disponibilidad sin cuenta (Priority: P1)

Un jugador abre la página del complejo, elige una fecha y ve el mapa de canchas con el estado de cada una para la hora elegida (libre, en proceso, reservada o bloqueada) y el calendario del día con el precio de cada turno. No necesita cuenta para mirar.

**Why this priority**: Es el primer paso de toda reserva y la razón por la que un jugador vuelve a la página.

**Independent Test**: Sin ingresar, abrir el complejo, cambiar de fecha y de hora y ver los colores y los precios.

**Acceptance Scenarios**:

1. **Given** un visitante sin cuenta, **When** elige una fecha, **Then** ve los turnos de cada cancha con su precio y su estado.
2. **Given** una hora elegida, **When** mira el mapa, **Then** cada cancha tiene el color de su estado: verde libre, amarillo en proceso, rojo reservada y gris bloqueada o en mantenimiento.
3. **Given** un día cerrado, **When** lo elige, **Then** ve el motivo y ningún turno.
4. **Given** una fecha fuera de la anticipación permitida por la política, **When** la elige, **Then** ve los turnos pero no puede separarlos.

---

### User Story 2 - Separar un turno y pagarlo (Priority: P1)

El jugador elige uno o varios turnos seguidos de una cancha y los separa. Si no tiene sesión, ingresa o crea su cuenta y vuelve al mismo turno. El turno queda separado solo para él durante el tiempo de la política. Ve el QR de Yape o Plin del complejo, el monto exacto y el tiempo que le queda; paga en su celular y sube la captura con el número de operación si lo tiene. Su reserva queda "por verificar".

**Why this priority**: Es la venta. Sin esto el sistema no genera ingresos.

**Independent Test**: Separar dos turnos seguidos, subir la captura y ver la reserva "por verificar".

**Acceptance Scenarios**:

1. **Given** un turno libre, **When** el cliente lo separa, **Then** queda en proceso para todos y solo él puede pagarlo durante el tiempo de separación.
2. **Given** un visitante sin sesión, **When** pulsa "Separar", **Then** se le pide ingresar o crear cuenta y, al terminar, vuelve al mismo turno.
3. **Given** dos personas que separan el mismo turno al mismo tiempo, **When** ambas confirman, **Then** solo una lo consigue y la otra ve un mensaje claro.
4. **Given** una reserva separada, **When** sube una captura válida, **Then** la reserva pasa a "por verificar" y el cajero la ve al instante.
5. **Given** una reserva separada, **When** se acaba el tiempo sin captura, **Then** la reserva vence y el horario vuelve a estar libre para todos.
6. **Given** un turno con anticipación menor a la mínima, en mantenimiento, bloqueado o sin precio, **When** intenta separarlo, **Then** no puede y ve el motivo.
7. **Given** varios turnos seguidos de la misma cancha, **When** los separa, **Then** forman una sola reserva con la suma de sus precios.

---

### User Story 3 - El cajero verifica los pagos (Priority: P1)

El cajero ve en vivo la lista de pagos por verificar: captura ampliable, monto esperado, cliente, número de operación y tiempo transcurrido. Confirma el pago (la reserva queda pagada) o lo rechaza con un motivo (la reserva se cancela y el horario se libera). El cliente recibe un correo en ambos casos. Los pagos que llevan más del tiempo de aviso de la política se resaltan para el cajero y el admin.

**Why this priority**: Cierra la venta; sin verificación ninguna reserva queda firme.

**Independent Test**: Con una reserva por verificar, confirmarla y luego rechazar otra con motivo.

**Acceptance Scenarios**:

1. **Given** una captura subida, **When** el cajero abre "Pagos por verificar", **Then** la ve sin recargar la página.
2. **Given** un pago por verificar, **When** el cajero lo confirma, **Then** la reserva queda pagada, el turno se pone rojo para todos y el cliente recibe la confirmación por correo.
3. **Given** un pago por verificar, **When** el cajero lo rechaza con motivo, **Then** la reserva se cancela, el turno se libera y el cliente recibe el motivo por correo.
4. **Given** un pago con más minutos que el aviso de la política, **When** el cajero o el admin miran la lista, **Then** aparece resaltado.
5. **Given** dos cajeros, **When** uno ya decidió un pago, **Then** el otro no puede decidirlo otra vez.

---

### User Story 4 - Mis reservas (Priority: P2)

El cliente ve sus reservas del complejo con su estado. Puede agregarlas a Google Calendar, compartirlas por WhatsApp y abrir "Cómo llegar". Dentro del plazo de la política puede cancelar una reserva pagada (queda una devolución pendiente para el cajero) o reprogramarla a otro turno libre; si el nuevo cuesta más, la diferencia se paga en caja.

**Why this priority**: Da autonomía al cliente y reduce llamadas al complejo.

**Independent Test**: Cancelar una reserva dentro del plazo y ver la devolución pendiente; intentar fuera del plazo y ver el aviso.

**Acceptance Scenarios**:

1. **Given** sus reservas, **When** abre "Mis reservas", **Then** ve las próximas primero, con fecha, cancha, monto y estado.
2. **Given** una reserva pagada dentro del plazo, **When** la cancela, **Then** se cancela, el turno se libera y queda registrada una devolución pendiente.
3. **Given** una reserva pagada fuera del plazo, **When** intenta cancelarla, **Then** se le explica que ya no aplica devolución y puede cancelar sin devolución.
4. **Given** una reserva pagada dentro del plazo, **When** la reprograma a otro turno libre de la misma duración, **Then** la reserva cambia de horario sin volver a pagar; si el nuevo precio es mayor, la diferencia se paga en caja.
5. **Given** una reserva separada o por verificar, **When** la cancela, **Then** se cancela sin devolución pendiente.
6. **Given** una reserva, **When** pulsa WhatsApp, **Then** se abre un mensaje ya escrito al complejo.

---

### User Story 5 - Todo en vivo (Priority: P2)

Cada cambio de estado (separado, por verificar, pagado, rechazado, vencido, cancelado, reprogramado, bloqueado) llega en menos de un segundo a las pantallas abiertas del complejo: mapa, calendario, pagos por verificar y mis reservas. Si se corta la conexión, al volver se recarga el estado actual.

**Why this priority**: Evita que dos personas peleen por un turno que ya no está libre.

**Independent Test**: Con dos navegadores abiertos, separar un turno en uno y verlo amarillo en el otro sin recargar.

**Acceptance Scenarios**:

1. **Given** dos visitantes mirando el mismo día, **When** uno separa un turno, **Then** el otro lo ve en proceso en menos de un segundo.
2. **Given** una conexión cortada, **When** se recupera, **Then** la pantalla muestra el estado actual sin recargar toda la página.

### Edge Cases

- El cliente sube la captura justo cuando vence la separación: si llega antes del vencimiento se acepta; después, se le explica que venció y puede separar otra vez.
- La captura no es una imagen o pesa más de 5 MB: se rechaza con un mensaje claro y la separación sigue corriendo.
- El admin bloquea un horario que ya tiene una reserva pagada: el bloqueo no la anula; se avisa al admin para que la resuelva (la regla se aplica desde esta feature).
- Una cancha pasa a mantenimiento con reservas futuras: las reservas siguen y el admin ve el aviso.
- Un cliente intenta separar más de 4 turnos seguidos o tener más de 2 reservas separadas a la vez: no puede (evita acaparar).
- Un complejo sin Yape ni Plin activos: se puede ver la disponibilidad pero no separar; se muestra "Reserva por WhatsApp".
- El cliente cierra la pestaña tras separar: al volver a "Mis reservas" retoma el pago mientras no venza.
- El cliente no confirmó su correo: puede mirar pero no separar hasta confirmarlo.
- Los precios se fijan al separar: un cambio de tarifa posterior no altera esa reserva.

## Requirements *(mandatory)*

### Functional Requirements

**Disponibilidad**

- **FR-001**: El sistema MUST mostrar sin cuenta los turnos de cualquier día de cada cancha visible con su precio y su estado: libre, en proceso (separado o por verificar), reservado, bloqueado, en mantenimiento, sin precio o cerrado.
- **FR-002**: El sistema MUST mostrar el plano del complejo con el estado de cada cancha para la fecha y hora elegidas, con los colores verde, amarillo, rojo y gris.
- **FR-003**: Solo MUST poder separarse turnos libres, con precio, dentro de la anticipación mínima y máxima de la política.

**Separación y pago**

- **FR-004**: El cliente MUST poder separar uno o hasta 4 turnos seguidos de una misma cancha; forman una sola reserva cuyo monto es la suma de los precios vigentes al separar.
- **FR-005**: Una reserva separada MUST quedar exclusiva del cliente durante el tiempo de separación de la política y vencer sola si no sube la captura a tiempo.
- **FR-006**: Nunca MUST existir dos reservas activas (separada, por verificar o pagada) que se crucen en la misma cancha, aun si dos personas lo intentan al mismo instante.
- **FR-007**: Un visitante sin sesión MUST ser llevado a ingresar o registrarse y volver al mismo turno elegido.
- **FR-008**: Un cliente MUST tener como máximo 2 reservas separadas al mismo tiempo en un complejo y su correo confirmado para separar.
- **FR-009**: La pantalla de pago MUST mostrar el QR de cada medio activo (Yape o Plin), el número, el titular, el monto exacto y el tiempo restante.
- **FR-010**: El cliente MUST poder subir una captura (PNG, JPG o WebP de hasta 5 MB) y un número de operación opcional; la reserva pasa a "por verificar". La captura solo la ven el cliente, el cajero y el admin del complejo.

**Verificación**

- **FR-011**: El cajero y el admin MUST ver en vivo los pagos por verificar con la captura ampliable, el monto, el cliente, el número de operación y el tiempo transcurrido, ordenados del más antiguo al más reciente.
- **FR-012**: El cajero o el admin MUST poder confirmar (reserva pagada) o rechazar con motivo (reserva cancelada); una decisión no se puede tomar dos veces.
- **FR-013**: Los pagos que superan el tiempo de aviso de la política MUST resaltarse.
- **FR-014**: El cliente MUST recibir un correo con la marca del complejo al confirmarse o rechazarse su pago.

**Mis reservas**

- **FR-015**: El cliente MUST ver sus reservas del complejo con fecha, cancha, monto y estado, y retomar el pago de una reserva separada vigente.
- **FR-016**: El cliente MUST poder cancelar una reserva; si estaba pagada y dentro del plazo de la política, MUST registrarse una devolución pendiente.
- **FR-017**: El cliente MUST poder reprogramar una reserva pagada dentro del plazo a otro turno libre de la misma cancha o de otra con la misma duración; si cuesta más, la diferencia queda pendiente de cobro en caja.
- **FR-018**: Cada reserva MUST ofrecer "Agregar a Google Calendar", "Compartir por WhatsApp" con el mensaje escrito y "Cómo llegar".

**En vivo y reglas**

- **FR-019**: Todo cambio de estado de una reserva o de la disponibilidad MUST llegar en menos de 1 segundo a las pantallas abiertas de esa empresa, y solo de esa empresa.
- **FR-020**: Al recuperar la conexión, la pantalla MUST recargar el estado actual.
- **FR-021**: Cada cambio de estado de una reserva MUST quedar registrado con quién, cuándo y desde qué estado.
- **FR-022**: Un complejo sin medios de pago activos MUST mostrar la disponibilidad y un botón de WhatsApp en vez de "Separar".

### Key Entities

- **Reserva**: cliente, cancha, inicio y fin, turnos que incluye, monto, estado (separada, por verificar, pagada, vencida o cancelada), vencimiento de la separación, motivo de rechazo o cancelación, reprogramada desde.
- **Pago**: reserva, medio (Yape o Plin), monto, captura, número de operación, estado, quién verificó y cuándo.
- **Devolución**: reserva, monto, estado (pendiente o hecha), motivo.
- **Cliente del complejo**: el usuario con su nombre, correo y celular dentro de la empresa.
- **Historial de la reserva**: cada cambio de estado con quién, cuándo y el estado anterior.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un cliente con cuenta separa un turno y sube la captura en menos de 2 minutos.
- **SC-002**: En una prueba de 50 intentos simultáneos sobre el mismo turno, exactamente 1 lo consigue y 0 reservas se cruzan.
- **SC-003**: El 100 % de las separaciones sin captura vencen y liberan el horario a más tardar 1 minuto después de su vencimiento.
- **SC-004**: Un cambio de estado se ve en las demás pantallas abiertas en menos de 1 segundo en el 95 % de los casos.
- **SC-005**: Un cajero verifica un pago en menos de 30 segundos desde que lo abre.
- **SC-006**: En la prueba "cada rol contra cada ruta", 0 accesos indebidos a capturas o reservas ajenas.
- **SC-007**: Todas las pantallas nuevas pasan la revisión de accesibilidad en computadora y celular.

## Assumptions

- Cada turno de la reserva dura lo que dice el horario del complejo (60 o 90 minutos); "varios turnos" son consecutivos y en la misma cancha.
- El precio de la reserva se fija al separarla.
- La reprogramación es una sola vez por reserva y no devuelve dinero si el nuevo turno es más barato; la diferencia a favor se resuelve en caja.
- Las devoluciones se hacen fuera del sistema (Yape o Plin manual); aquí solo se registran como pendientes. Marcarlas como hechas llega con caja.
- El cajero es quien verifica; el admin también puede hacerlo.
- La reserva en mostrador, el comprobante interno y el turno de caja llegan con la feature de caja y tienda.
- El aviso por pago sin verificar se muestra en las pantallas; el aviso por correo o push llega con las notificaciones.
