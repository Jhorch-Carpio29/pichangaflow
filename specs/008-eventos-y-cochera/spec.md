# Feature Specification: Eventos y cochera

**Feature Branch**: `008-eventos-y-cochera`

**Created**: 2026-12-08

**Status**: Draft

**Input**: User description: "008 Eventos y cochera: el cliente solicita o el admin registra el alquiler de canchas o del complejo por días; el admin aprueba viendo los choques, el adelanto y el saldo se cobran en caja y los días salen morados; los conciertos tienen entradas con QR que el garitero valida en la puerta; el garitero ve las reservas de hoy y maneja la cochera."

**Requisitos que cubre**: RF-EVE-01 a RF-EVE-14, RF-GAR-01 a RF-GAR-06, RF-CFG-11, los estados de un evento y la sincronía de eventos y entradas de `requisitos-funcionales.md`, y el principio V de la constitución (nunca dos usos del mismo espacio a la vez).

**Fuera de alcance**: venta de entradas en línea (RF-EVE-15), escaneo sin internet (RF-GAR-07), dashboards (RF-REP), chatbot, campana de notificaciones y notificaciones push, pago del adelanto en línea con QR o Culqi (aquí se cobra en caja).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Solicitar o registrar un evento con su total (Priority: P1)

El admin define la tarifa por día de cada cancha y la del complejo completo. Un cliente con cuenta pide el alquiler desde la página del complejo: elige tipo de evento (campeonato, concierto, corporativo, celebración u otro), uno o varios días seguidos, canchas o todo el complejo, asistentes estimados y un contacto; ve el total antes de enviar y la solicitud queda SOLICITADA. El admin también registra desde el panel los eventos acordados en persona o por teléfono, que nacen APROBADOS. En ambos casos el admin puede ajustar el total indicando el motivo.

**Why this priority**: Sin solicitud ni total no hay evento que aprobar ni cobrar.

**Independent Test**: Con la cancha 1 a S/ 400 por día, pedir un campeonato de 2 días en la cancha 1, ver total S/ 800 y la solicitud en el panel del admin; registrar otro desde el panel y verlo APROBADO.

**Acceptance Scenarios**:

1. **Given** canchas con tarifa por día, **When** el cliente elige días y canchas, **Then** ve el total = suma de la tarifa por día de cada cancha elegida por cada día (o la del complejo completo por día).
2. **Given** una cancha sin tarifa por día, **When** el cliente arma la solicitud, **Then** esa cancha no se ofrece para eventos.
3. **Given** un visitante sin sesión, **When** quiere solicitar, **Then** ingresa o se registra y vuelve a su solicitud.
4. **Given** una solicitud enviada, **When** el admin abre "Eventos", **Then** la ve en vivo como SOLICITADA con sus datos.
5. **Given** el admin, **When** registra un evento desde el panel con cliente, tipo, días y espacios, **Then** nace APROBADO y sus días quedan apartados.
6. **Given** un evento SOLICITADO o APROBADO, **When** el admin cambia el total, **Then** debe escribir el motivo y queda registrado quién y cuándo.

---

### User Story 2 - Aprobar con choques a la vista y días en morado (Priority: P1)

El admin abre una solicitud y ve las reservas activas que chocan con esos días y espacios. No puede aprobar mientras haya choques: primero las reprograma o cancela (con su devolución). Al aprobar, los días quedan apartados, se pintan morados en el mapa y el calendario de todos, nadie puede reservarlos y el cliente recibe un correo. También puede rechazar con motivo.

**Why this priority**: Es la regla que protege a los clientes que ya reservaron y evita cruces.

**Independent Test**: Con una reserva pagada el sábado en la cancha 1, abrir una solicitud de ese sábado, ver el choque, no poder aprobar, cancelar la reserva, aprobar y ver el sábado morado en el mapa público sin recargar.

**Acceptance Scenarios**:

1. **Given** una solicitud con reservas activas (separadas, pendientes o pagadas) en sus días y espacios, **When** el admin la abre, **Then** ve cada choque con cliente, cancha, hora y estado, y el botón aprobar está deshabilitado.
2. **Given** una solicitud sin choques, **When** el admin la aprueba, **Then** pasa a APROBADO, el cliente recibe un correo con el monto del adelanto y su plazo, y los días se ven morados en todas las pantallas en vivo.
3. **Given** días apartados para un evento, **When** un cliente o cajero intenta reservar un turno en ellos, **Then** no puede.
4. **Given** dos eventos que piden el mismo espacio y día, **When** el admin aprueba ambos a la vez, **Then** solo uno se aprueba y el otro muestra el choque.
5. **Given** una solicitud, **When** el admin la rechaza con motivo, **Then** pasa a RECHAZADO y el cliente recibe el motivo por correo.

---

### User Story 3 - Adelanto, saldo, vencimiento, cancelación y "Mis eventos" (Priority: P1)

El cajero o el admin cobran el adelanto (el porcentaje de la política) y luego el saldo en efectivo, Yape o Plin dentro de su turno de caja. Con el adelanto pagado el evento pasa a CONFIRMADO. Si el adelanto no se paga dentro del plazo de la política, el evento se cancela solo y libera sus días. El admin puede cancelar un evento según la política, dejando la devolución pendiente para caja. El cliente ve en "Mis eventos" el estado, las fechas, lo pagado y el saldo.

**Why this priority**: Un evento solo es real cuando se paga; sin vencimiento los días quedarían tomados para siempre.

**Independent Test**: Aprobar un evento de S/ 800 con adelanto del 50 %, cobrar S/ 400 en Yape, verlo CONFIRMADO con saldo S/ 400 en "Mis eventos"; dejar otro sin adelanto pasado el plazo y ver sus días libres.

**Acceptance Scenarios**:

1. **Given** un evento APROBADO, **When** el cajero cobra al menos el adelanto, **Then** el evento pasa a CONFIRMADO, el cobro entra a su turno con su medio y el cliente lo ve en vivo.
2. **Given** un evento con pagos, **When** se cobra más, **Then** nunca se puede cobrar más que el saldo; con saldo 0 se muestra "Pagado".
3. **Given** un evento APROBADO sin adelanto, **When** pasa el plazo de la política, **Then** pasa a CANCELADO, sus días se liberan en vivo y el cliente recibe un correo.
4. **Given** un evento CONFIRMADO, **When** el admin lo cancela con motivo, **Then** pasa a CANCELADO, libera sus días y queda una devolución pendiente según la política.
5. **Given** un evento CONFIRMADO, **When** pasa su último día, **Then** pasa a FINALIZADO.
6. **Given** un cliente, **When** abre "Mis eventos", **Then** ve cada evento con estado, tipo, fechas, espacios, total, pagado y saldo, y nunca los de otro cliente.

---

### User Story 4 - Entradas de concierto y aforo en vivo (Priority: P2)

Solo para conciertos. El admin define los tipos de entrada (por ejemplo, General y VIP) con su cantidad, sin pasar el aforo del concierto, y genera entradas con un código QR único cada una. Las descarga en un archivo para entregarlas al organizador. Ve el aforo en vivo: generadas, usadas y disponibles por tipo. Puede anular una entrada perdida o duplicada, que desde ese momento se rechaza en la puerta.

**Why this priority**: Los conciertos son los eventos de mayor ingreso, pero solo una parte de los eventos son conciertos.

**Independent Test**: En un concierto con aforo 300, generar 200 General y 50 VIP, descargar el archivo con 250 códigos, anular una y ver el aforo con 249 válidas.

**Acceptance Scenarios**:

1. **Given** un evento que no es concierto, **When** el admin lo abre, **Then** no ve la opción de entradas.
2. **Given** un concierto CONFIRMADO, **When** el admin genera entradas por tipo, **Then** cada una tiene un código único e imposible de adivinar, y la suma nunca pasa el aforo.
3. **Given** entradas generadas, **When** el admin las descarga, **Then** obtiene un archivo con el QR, el código, el tipo y el concierto de cada una.
4. **Given** una entrada, **When** el admin la anula con motivo, **Then** queda anulada y el aforo se actualiza.
5. **Given** el panel de aforo abierto, **When** un garitero marca una entrada usada, **Then** los contadores cambian en vivo.

---

### User Story 5 - El garitero en la puerta (Priority: P2)

El garitero trabaja desde el celular. Durante un concierto escanea las entradas con la cámara o digita el código si el QR no se lee; ve en grande "Válida" (concierto y tipo) o "Rechazada" con el motivo (otro evento, otra fecha, ya usada o anulada). Una entrada válida queda usada y sirve una sola vez, aunque dos gariteros la escaneen a la vez. Fuera de conciertos, ve las reservas de hoy con su estado en vivo y las busca por DNI o nombre.

**Why this priority**: Sin control en la puerta las entradas se duplican; la lista de hoy evita discusiones en el ingreso.

**Independent Test**: Escanear una entrada válida y verla "Válida · VIP", escanearla otra vez y verla "Rechazada · ya usada"; buscar por DNI una reserva de hoy.

**Acceptance Scenarios**:

1. **Given** un concierto en curso hoy, **When** el garitero escanea una entrada válida, **Then** ve "Válida" con concierto y tipo, y la entrada queda usada con quién y cuándo.
2. **Given** una entrada usada, anulada, de otro evento o de otra fecha, **When** se escanea, **Then** ve "Rechazada" con el motivo y, si ya se usó, a qué hora.
3. **Given** dos gariteros, **When** escanean la misma entrada a la vez, **Then** solo uno ve "Válida".
4. **Given** un QR que no se lee, **When** el garitero digita el código, **Then** obtiene el mismo resultado.
5. **Given** que hoy no hay concierto, **When** el garitero abre el panel, **Then** no ve el escáner de entradas.
6. **Given** reservas hoy, **When** el garitero abre "Reservas de hoy", **Then** las ve por hora con cliente, cancha y estado, cambian en vivo y puede buscar por DNI o nombre.

---

### User Story 6 - Cochera (Priority: P3)

El admin configura la cochera: número de espacios, tarifa por hora y horas gratis para quien tiene una reserva pagada ese día. El garitero, con su turno de caja abierto, registra el ingreso de un vehículo (placa y tipo) viendo los espacios libres, y la salida: el sistema calcula el tiempo y el monto (o gratis con reserva) y el cobro entra a su turno.

**Why this priority**: Es un ingreso extra útil, pero el complejo funciona sin ella.

**Independent Test**: Con 20 espacios a S/ 3 por hora y 2 horas gratis con reserva, ingresar la placa ABC-123, ver 19 libres, darle salida a las 2 h 10 min sin reserva y cobrar S/ 9 en efectivo.

**Acceptance Scenarios**:

1. **Given** la cochera configurada, **When** el garitero registra un ingreso con placa y tipo (auto, moto u otro), **Then** baja en 1 el número de libres en vivo.
2. **Given** la cochera llena, **When** se intenta registrar otro ingreso, **Then** no se permite y se avisa.
3. **Given** una placa que ya está adentro, **When** se registra otra vez, **Then** no se permite.
4. **Given** un vehículo adentro, **When** el garitero registra su salida, **Then** ve el tiempo y el monto (cada hora iniciada se cobra completa, menos las horas gratis si el cliente tiene una reserva pagada hoy) y cobra en efectivo, Yape o Plin dentro de su turno; si el monto es 0, sale sin cobro.
5. **Given** un garitero sin turno de caja abierto, **When** quiere registrar una salida con cobro, **Then** se le pide abrir su turno.

---

### Edge Cases

- Una solicitud cuyos días ya pasaron o empiezan hoy: no se puede enviar; el admin sí puede registrar un evento para hoy si no hay choques.
- Un evento por varios días que cruza un feriado o bloqueo: se muestra como choque y no se aprueba hasta quitarlo.
- Un evento del complejo completo choca con cualquier reserva o evento en cualquier cancha esos días.
- Cancelar un evento CONFIRMADO con más de las horas de la política antes del primer día devuelve todo lo pagado; con menos, el adelanto no se devuelve y el saldo pagado sí.
- El cliente intenta cancelar su propio evento: lo pide por WhatsApp o al complejo; solo el admin cancela.
- Un evento APROBADO al que se le cobra parte del adelanto sigue APROBADO; vence igual si no completa el adelanto en el plazo.
- Generar entradas de un concierto que aún no está CONFIRMADO: no se permite.
- Una entrada escaneada antes del día del concierto se rechaza por "otra fecha".
- La cochera con espacios bajados por el admin por debajo de los ocupados: no se permite.
- Un vehículo que sigue adentro al cerrar el turno de caja del garitero: queda adentro; su salida se cobra en el turno de quien la registre.
- Repetir una confirmación (doble toque, reintento) no duplica cobros, entradas ni ingresos de cochera.

## Requirements *(mandatory)*

### Functional Requirements

**Tarifas y solicitud**

- **FR-001**: El admin MUST poder definir una tarifa por día para cada cancha y una para el complejo completo; sin tarifa, ese espacio no se ofrece para eventos.
- **FR-002**: Un cliente con cuenta MUST poder solicitar un evento con tipo (campeonato, concierto, corporativo, celebración u otro), uno o varios días seguidos, canchas o complejo completo, asistentes estimados, nombre y celular de contacto y un comentario opcional; los conciertos piden también el aforo.
- **FR-003**: El total MUST calcularse como la suma por día de la tarifa de cada espacio elegido y mostrarse antes de enviar; el admin MUST poder ajustarlo con motivo, quedando registrado.
- **FR-004**: El admin MUST poder registrar un evento desde el panel para un cliente (con cuenta o de mostrador), que nace APROBADO.

**Aprobación y bloqueo de días**

- **FR-005**: El admin MUST ver las reservas activas, eventos, feriados y bloqueos que chocan con los días y espacios del evento, y MUST NOT poder aprobarlo mientras existan.
- **FR-006**: Aprobar o rechazar MUST hacerse con motivo al rechazar; al aprobar los días quedan apartados, y nunca dos eventos o un evento y una reserva activa ocupan el mismo espacio el mismo día, aun con aprobaciones simultáneas.
- **FR-007**: Los días apartados de eventos APROBADOS o CONFIRMADOS MUST verse morados en el mapa y el calendario públicos y del personal, y MUST NOT poder reservarse en línea ni en mostrador.
- **FR-008**: El cliente MUST recibir un correo al aprobarse (con adelanto y plazo), rechazarse (con motivo) o cancelarse su evento.

**Pagos y estados**

- **FR-009**: El cajero y el admin MUST poder cobrar pagos de un evento APROBADO o CONFIRMADO en efectivo (con vuelto), Yape o Plin dentro de su turno de caja, sin pasar el saldo; cada pago queda en el turno y puede emitir comprobante interno.
- **FR-010**: Cuando lo pagado alcanza el adelanto (porcentaje de la política sobre el total) el evento MUST pasar a CONFIRMADO.
- **FR-011**: Un evento APROBADO sin adelanto completo al vencer el plazo de la política MUST pasar solo a CANCELADO y liberar sus días.
- **FR-012**: El admin MUST poder cancelar un evento APROBADO o CONFIRMADO con motivo; se libera y se crea la devolución pendiente que corresponda según la política, que caja marca como hecha como en la 007.
- **FR-013**: Un evento CONFIRMADO MUST pasar a FINALIZADO al terminar su último día.
- **FR-014**: El cliente MUST ver en "Mis eventos" sus eventos con estado, tipo, fechas, espacios, total, pagado y saldo; el admin MUST ver todos los eventos filtrados por estado y mes.

**Entradas de concierto**

- **FR-015**: Solo en conciertos CONFIRMADOS el admin MUST poder definir tipos de entrada con cantidad y generar entradas con un código único no adivinable, sin pasar el aforo.
- **FR-016**: El admin MUST poder descargar las entradas en un archivo con QR, código, tipo y concierto.
- **FR-017**: El admin MUST poder anular una entrada con motivo; una entrada anulada se rechaza en la puerta.
- **FR-018**: El admin y los gariteros MUST ver el aforo por tipo (generadas, usadas, anuladas y disponibles) actualizado en vivo.

**Puerta y reservas de hoy**

- **FR-019**: El garitero MUST poder validar una entrada escaneando su QR con la cámara o digitando su código, y ver en grande "Válida" (concierto y tipo) o "Rechazada" con motivo: no existe, otro evento, otra fecha, ya usada (con hora) o anulada.
- **FR-020**: Una entrada válida MUST quedar usada con quién y cuándo, una sola vez aunque dos gariteros la validen a la vez.
- **FR-021**: El escáner de entradas MUST mostrarse solo el día de un concierto CONFIRMADO.
- **FR-022**: El garitero MUST ver las reservas de hoy con hora, cancha, cliente y estado en vivo, y buscarlas por DNI o nombre.

**Cochera**

- **FR-023**: El admin MUST poder configurar la cochera: número de espacios, tarifa por hora y horas gratis con reserva pagada del día.
- **FR-024**: El garitero MUST poder registrar el ingreso de un vehículo con placa y tipo, viendo los espacios libres; no se permite con la cochera llena ni con una placa que ya está adentro.
- **FR-025**: Al registrar la salida, el sistema MUST calcular el tiempo y el monto (horas iniciadas × tarifa, menos las horas gratis si la placa se asocia a un cliente con reserva pagada hoy) y cobrarlo en el turno de caja de quien registra la salida; sin turno abierto no se cobra.

**Vivo, auditoría y permisos**

- **FR-026**: Las solicitudes, aprobaciones, pagos, cancelaciones, días morados, aforo y espacios libres de la cochera MUST llegar en vivo a las pantallas de la empresa en menos de 1 segundo.
- **FR-027**: Cada cambio de estado de evento, ajuste de total, pago, entrada generada, anulada o usada, e ingreso o salida de cochera MUST quedar en la auditoría con usuario y hora de Lima, y repetir una confirmación MUST NOT duplicarla.
- **FR-028**: Permisos: el cliente solo solicita y ve sus eventos; el admin gestiona eventos, tarifas, entradas y cochera; el cajero cobra pagos de eventos; el garitero valida entradas, ve reservas de hoy, maneja la cochera y abre su turno de caja solo para cobrar la cochera.

### Key Entities

- **Evento**: cliente, tipo, días (inicio y fin), espacios (canchas o complejo completo), asistentes, aforo (conciertos), contacto, total, motivo del ajuste, estado (SOLICITADO, APROBADO, CONFIRMADO, FINALIZADO, RECHAZADO, CANCELADO), motivo, plazo del adelanto.
- **Pago de evento**: evento, monto, medio, turno de caja, quién y cuándo.
- **Tarifa por día**: cancha (o complejo completo) y monto por día.
- **Tipo de entrada**: concierto, nombre y cantidad.
- **Entrada**: tipo, código único, estado (válida, usada, anulada), usada por y cuándo, motivo de anulación.
- **Configuración de cochera**: espacios, tarifa por hora, horas gratis con reserva.
- **Estadía en cochera**: placa, tipo de vehículo, ingreso, salida, quién, minutos, monto, medio y turno de caja.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un cliente envía una solicitud de evento de 2 días en menos de 2 minutos.
- **SC-002**: En una prueba de 10 aprobaciones simultáneas de eventos sobre el mismo espacio y día, exactamente 1 se aprueba; nunca hay un evento y una reserva activa en el mismo espacio y día.
- **SC-003**: En una prueba de 20 validaciones simultáneas de la misma entrada, exactamente 1 sale "Válida".
- **SC-004**: El garitero valida una entrada y ve el resultado en menos de 2 segundos desde que la cámara la lee.
- **SC-005**: Aprobar o cancelar un evento se ve (días morados o libres) en las demás pantallas en menos de 1 segundo en el 95 % de los casos.
- **SC-006**: En la prueba "cada rol contra cada ruta", 0 accesos indebidos a eventos, entradas, puerta o cochera.
- **SC-007**: El 100 % de los cobros de eventos y cochera aparecen en el turno de caja de quien cobró y cuadran al céntimo.
- **SC-008**: Todas las pantallas nuevas pasan la revisión de accesibilidad en computadora y celular.

## Assumptions

- Los días de un evento son días calendario completos de Lima, seguidos, dentro del horario del complejo; un evento ocupa todo el día de cada espacio elegido.
- El adelanto y su plazo salen de las políticas que ya existen (porcentaje de adelanto y plazo en días); el plazo cuenta desde la aprobación.
- La devolución al cancelar usa las horas de cancelación de la política: antes de ese límite se devuelve todo lo pagado; después, se devuelve solo lo pagado por encima del adelanto. Si el complejo cancela por su cuenta, el admin puede marcar "devolver todo".
- El cliente no paga el adelanto en línea en esta versión; lo paga en caja o por Yape/Plin al cajero, quien lo registra.
- Las entradas no tienen precio en el sistema: el organizador las vende por su cuenta.
- La placa se asocia a una reserva cuando el garitero elige al cliente de las reservas de hoy al registrar el ingreso; sin cliente no hay horas gratis.
- El garitero usa el mismo turno de caja de la 007, limitado a cobros de cochera.
- Depende de la 005 (canchas, horarios, feriados, bloqueos, políticas), la 006 (reservas, regla de no cruce, avisos en vivo, correo) y la 007 (turno de caja, comprobantes, devoluciones).
