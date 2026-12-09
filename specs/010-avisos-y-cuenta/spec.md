# Feature Specification: Avisos y cuenta del cliente

**Feature Branch**: `010-avisos-y-cuenta`

**Created**: 2026-12-09

**Status**: Draft

**Input**: User description: "010 Avisos y cuenta del cliente: campana de notificaciones en el panel de cada rol, correos que faltan y recordatorio 2 horas antes del turno; Mi perfil, Historial de todos los complejos y Privacidad (descargar datos y eliminar cuenta) para el cliente; favoritos. Debe aguantar la prueba de carga."

**Requisitos que cubre**: RF-NOT-03, RF-NOT-04 (solo el correo que falta: cancelación de reserva), RF-NOT-07, RF-CLI-01, RF-CLI-02, RF-CLI-03 y RF-CLI-04 de `requisitos-funcionales.md`; RNF-PRI-01 y RNF-PRI-03.

**Ya hecho antes**: tiempo real (RF-NOT-01 y 02, 006), botones de WhatsApp (RF-NOT-05) y los correos de cuenta, invitación, pago confirmado o rechazado y eventos (RF-NOT-04, 003 a 008).

**Fuera de alcance**: push del navegador (RF-NOT-06), autocompletar el DNI (RF-EXT-01), chatbot (RF-IA; botón flotante de robot abajo a la derecha, siguiente feature) y panel global (RF-AG-06 a 10).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Campana de avisos en el panel (Priority: P1)

Cada persona que entra al panel de un complejo (admin, cajero, garitero o cliente) ve una campana arriba con el número de avisos sin leer. Al abrirla ve la lista de avisos más recientes, cada uno con su texto, su hora y un enlace a la pantalla donde se atiende. El número sube solo cuando llega un aviso nuevo, sin recargar. Puede marcar uno o todos como leídos.

Qué avisa a quién:

| Ocurre | Recibe el aviso |
|---|---|
| Un cliente sube la captura de un pago | Cajeros y admin del complejo |
| Un cliente cancela su reserva | Cajeros y admin |
| Llega una solicitud de evento | Admin |
| Un producto baja a su stock mínimo o menos | Admin |
| Caja confirma o rechaza el pago del cliente | Ese cliente |
| El complejo cancela o reprograma la reserva del cliente | Ese cliente |
| El admin aprueba, rechaza o cancela el evento del cliente | Ese cliente |
| Faltan 2 horas para el turno pagado del cliente | Ese cliente |

**Why this priority**: Hoy nadie se entera de lo nuevo si no tiene abierta la pantalla correcta; los pagos por verificar se quedan esperando y el cliente no sabe que ya le confirmaron.

**Independent Test**: Con el cajero en cualquier pantalla del panel, un cliente sube una captura; en menos de 2 segundos la campana del cajero muestra 1 y el aviso "Nuevo pago por verificar" lleva a Pagos por verificar. Al abrirlo, el contador vuelve a 0.

**Acceptance Scenarios**:

1. **Given** un cajero con el panel abierto, **When** un cliente sube la captura de un pago, **Then** su campana suma 1 en menos de 2 segundos y el aviso enlaza a Pagos por verificar.
2. **Given** un cliente con una reserva por verificar, **When** caja confirma o rechaza el pago, **Then** el cliente ve el aviso en su campana con el motivo si fue rechazo, y el aviso enlaza a su reserva.
3. **Given** avisos sin leer, **When** la persona abre un aviso o elige "Marcar todo como leído", **Then** el contador baja y el aviso queda como leído, también en sus otras pestañas o equipos.
4. **Given** un aviso dirigido a "caja", **When** lo lee un cajero, **Then** sigue sin leer para los demás cajeros y el admin (cada persona lleva su propia lectura).
5. **Given** un garitero, **When** abre el panel, **Then** ve su campana (vacía si nada le corresponde) sin errores.
6. **Given** avisos de otro complejo, **When** una persona abre la campana en este complejo, **Then** solo ve los de este complejo.
7. **Given** una persona con más de 50 avisos, **When** abre la campana, **Then** ve los 20 más recientes y puede cargar más.

---

### User Story 2 - Mi perfil (Priority: P1)

El cliente abre "Mi perfil" y edita su nombre, DNI y celular. Si cambia su correo, el sistema le envía un enlace al correo nuevo y el cambio solo vale cuando lo confirma; mientras tanto sigue ingresando con el anterior. También puede cambiar su contraseña escribiendo la actual.

**Why this priority**: El cliente necesita su celular y DNI correctos para que el complejo lo contacte y para el comprobante; hoy no tiene dónde cambiarlos.

**Independent Test**: Cambiar el celular a 987654321 y guardar; reservar en el complejo y ver ese celular en la agenda del cajero. Cambiar el correo y ver que no cambia hasta abrir el enlace del correo nuevo.

**Acceptance Scenarios**:

1. **Given** un cliente con sesión, **When** abre Mi perfil, **Then** ve su nombre, DNI, celular y correo actuales.
2. **Given** datos válidos (nombre de 2 a 80 letras, DNI de 8 dígitos, celular peruano de 9 dígitos que empieza en 9), **When** guarda, **Then** se guardan y se ven en todos los complejos.
3. **Given** un DNI o un celular inválidos, **When** intenta guardar, **Then** ve qué campo corregir.
4. **Given** un correo nuevo libre, **When** lo pide, **Then** recibe un enlace en el correo nuevo que vence en 24 horas; al abrirlo el correo cambia y sus otras sesiones se cierran.
5. **Given** un correo que ya usa otra cuenta, **When** lo pide, **Then** se le dice que no está disponible.
6. **Given** su contraseña actual correcta y una nueva de al menos 8 caracteres, **When** la cambia, **Then** se guarda y sus otras sesiones se cierran.

---

### User Story 3 - Historial de todos los complejos (Priority: P1)

El cliente abre "Historial" y ve en una sola lista sus reservas y pagos de todos los complejos donde reservó con su cuenta, de la más reciente a la más antigua: complejo, cancha, fecha y hora, monto, estado y medio de pago. Puede filtrar por complejo y año, y cada fila lleva al detalle en el complejo correspondiente.

**Why this priority**: Una sola cuenta para todos los complejos es una promesa de la plataforma; hoy solo ve las reservas del complejo donde está.

**Independent Test**: Un cliente con 2 reservas en el complejo A y 1 en el complejo B abre Historial en A y ve las 3, con el nombre de cada complejo; filtra por B y ve 1.

**Acceptance Scenarios**:

1. **Given** reservas del cliente en varios complejos, **When** abre Historial, **Then** ve todas ordenadas de la más reciente a la más antigua con complejo, cancha, fecha, monto, estado y medio de pago.
2. **Given** el historial, **When** filtra por complejo o por año, **Then** solo ve esas reservas.
3. **Given** una fila, **When** la abre, **Then** llega al detalle de la reserva en el subdominio de ese complejo.
4. **Given** un complejo suspendido o dado de baja, **When** abre Historial, **Then** ve igual sus reservas de ese complejo marcadas como "complejo no disponible", sin enlace.
5. **Given** un cliente sin reservas, **When** abre Historial, **Then** ve un mensaje que lo invita a reservar.
6. **Given** que uno de sus complejos no responde, **When** abre Historial, **Then** ve las reservas de los demás y un aviso de que faltan datos de ese complejo.

---

### User Story 4 - Correos de cancelación y recordatorio (Priority: P2)

Cuando una reserva se cancela (la cancela el cliente o el complejo), el cliente recibe un correo con el detalle y, si corresponde, el monto de la devolución. Dos horas antes de cada turno pagado, el cliente recibe un correo y un aviso en la campana con la cancha, la hora, la dirección y el botón "Cómo llegar". El recordatorio sale una sola vez por reserva.

**Why this priority**: Reduce las inasistencias y da constancia de la cancelación, pero el sistema funciona sin ellos.

**Independent Test**: Una reserva pagada que empieza en 1 h 59 min recibe un solo correo de recordatorio aunque la tarea corra varias veces; cancelar otra reserva pagada con devolución envía el correo con el monto.

**Acceptance Scenarios**:

1. **Given** una reserva pagada que empieza dentro de las próximas 2 horas y aún no tiene recordatorio, **When** corre la tarea de cada minuto, **Then** se envía un correo y un aviso al cliente, y queda marcada para no repetirse.
2. **Given** una reserva creada o pagada a menos de 2 horas de su inicio, **When** corre la tarea, **Then** también recibe recordatorio si faltan al menos 15 minutos; si faltan menos, no.
3. **Given** una reserva cancelada, por verificar o de mostrador sin correo, **When** corre la tarea, **Then** no se envía recordatorio.
4. **Given** una reserva cancelada por el cliente o por el complejo, **When** se cancela, **Then** el cliente recibe un correo con el complejo, la cancha, la fecha, el motivo y la devolución si la hay.
5. **Given** que el envío de un correo falla, **When** ocurre, **Then** la cancelación o el pago no se deshacen y el error queda registrado.

---

### User Story 5 - Privacidad: descargar mis datos y eliminar mi cuenta (Priority: P2)

El cliente abre "Privacidad" y puede descargar todos sus datos (perfil y reservas, pagos, eventos y avisos de todos los complejos) en un archivo. También puede pedir la eliminación de su cuenta: escribe su contraseña, confirma, y su cuenta se cierra de inmediato. Sus datos personales se borran o se reemplazan por "Cliente eliminado"; los montos, fechas y comprobantes quedan para la contabilidad de cada complejo.

**Why this priority**: Lo exige la Ley 29733 (RNF-PRI-01 y 03), pero lo usan pocos clientes.

**Independent Test**: Descargar el archivo y ver en él las reservas de dos complejos. Eliminar la cuenta, intentar ingresar y no poder; en el complejo, la reserva pasada aparece a nombre de "Cliente eliminado" con su monto intacto.

**Acceptance Scenarios**:

1. **Given** un cliente con sesión, **When** pide descargar sus datos, **Then** obtiene un archivo legible con su perfil y sus reservas, pagos, eventos y avisos de todos los complejos.
2. **Given** un cliente sin reservas ni eventos activos a futuro, **When** confirma la eliminación con su contraseña, **Then** su cuenta queda eliminada, se cierran todas sus sesiones y no puede volver a ingresar con ese correo y contraseña.
3. **Given** un cliente con reservas o eventos activos a futuro, **When** pide eliminar su cuenta, **Then** se le pide cancelarlos antes y se le muestran cuáles.
4. **Given** una cuenta eliminada, **When** el complejo ve sus reportes, cierres o comprobantes, **Then** las cifras no cambian y el nombre aparece como "Cliente eliminado", sin DNI, correo ni celular.
5. **Given** una contraseña equivocada, **When** intenta eliminar, **Then** no se elimina nada.
6. **Given** una cuenta eliminada, **When** alguien se registra después con el mismo correo, **Then** obtiene una cuenta nueva, sin el historial anterior.

---

### User Story 6 - Complejos favoritos (Priority: P3)

El cliente marca un complejo como favorito con un corazón en su página y ve sus favoritos en Historial (arriba) para volver rápido.

**Why this priority**: Es "Podría"; aporta comodidad.

**Independent Test**: Marcar el complejo A como favorito, ir al complejo B y ver A en la sección de favoritos con su enlace.

**Acceptance Scenarios**:

1. **Given** un cliente con sesión en la página de un complejo, **When** toca el corazón, **Then** el complejo queda como favorito; al tocarlo de nuevo, deja de serlo.
2. **Given** favoritos guardados, **When** abre Historial en cualquier complejo, **Then** los ve con nombre, logo y enlace.
3. **Given** una persona sin sesión, **When** toca el corazón, **Then** se le pide ingresar y vuelve a la misma página.

---

### Edge Cases

- Un aviso para "caja" mientras no hay ningún cajero conectado: queda guardado y lo ven al entrar.
- Muchos avisos iguales seguidos (por ejemplo, 30 capturas en una hora): cada uno es un aviso; la campana muestra "99+" desde 100 sin leer.
- La persona pierde su rol en el complejo (personal desactivado): deja de ver los avisos de ese rol.
- El stock baja al mínimo, sube y vuelve a bajar el mismo día: un aviso cada vez que cruza el mínimo hacia abajo, no en cada venta debajo del mínimo.
- El cliente reserva en un complejo nuevo: ese complejo entra a su historial desde esa reserva.
- Un cliente con reservas en 20 complejos: el historial sigue cargando rápido y por páginas.
- Una reserva reprogramada después de enviar el recordatorio: recibe otro recordatorio para el horario nuevo.
- La tarea de recordatorios corre dos veces a la vez: cada reserva recibe un solo correo.
- El cliente cambia su correo a uno y luego a otro antes de confirmar: solo vale el último enlace.
- Una cuenta de personal (cajero, admin) también es la de un cliente: no puede eliminarla mientras tenga una membresía activa; se le indica pedirle al admin que lo desactive.
- Los avisos viejos: se guardan 90 días y luego se borran.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El sistema MUST mostrar una campana con el número de avisos sin leer en el panel de cada rol de la empresa (admin, cajero, garitero y cliente), actualizado en vivo.
- **FR-002**: El sistema MUST crear los avisos de la tabla de la Historia 1 en el momento en que ocurre cada hecho, dirigidos a una persona o a un rol de la empresa, con texto claro y enlace a la pantalla donde se atiende.
- **FR-003**: Cada persona MUST llevar su propia lectura de cada aviso; marcar uno o todos como leídos se refleja en todas sus pestañas y equipos.
- **FR-004**: El sistema MUST mostrar solo los avisos de la empresa del subdominio y del rol actual de la persona.
- **FR-005**: El cliente MUST poder editar nombre, DNI y celular, y cambiar su correo solo con un enlace de confirmación enviado al correo nuevo que vence en 24 horas.
- **FR-006**: El cliente MUST poder cambiar su contraseña escribiendo la actual; al cambiar correo o contraseña se cierran sus otras sesiones.
- **FR-007**: El sistema MUST mostrar al cliente el historial de sus reservas y pagos de todos los complejos donde reservó, ordenado y paginado, con filtros por complejo y año, consultando solo los complejos donde tiene reservas.
- **FR-008**: El sistema MUST enviar un correo al cliente cuando su reserva se cancela, con el motivo y la devolución si la hay.
- **FR-009**: El sistema MUST enviar un recordatorio (correo y aviso) 2 horas antes de cada turno pagado con correo, una sola vez por reserva y horario, y no enviarlo si faltan menos de 15 minutos.
- **FR-010**: El cliente MUST poder descargar sus datos de todos los complejos en un archivo legible.
- **FR-011**: El cliente MUST poder eliminar su cuenta con su contraseña si no tiene reservas ni eventos activos a futuro ni membresías de personal activas; la eliminación cierra sus sesiones, borra o reemplaza sus datos personales en todos los complejos y conserva montos, fechas y comprobantes.
- **FR-012**: El cliente MUST poder marcar y desmarcar complejos favoritos y verlos en Historial.
- **FR-013**: Un correo o un aviso que falla MUST NOT deshacer la operación que lo originó; el error queda registrado.
- **FR-014**: El sistema MUST borrar los avisos con más de 90 días.
- **FR-015**: Las pantallas Mi perfil, Historial y Privacidad MUST reemplazar las que hoy dicen "Próximamente" en el menú del cliente.

### Key Entities

- **Aviso**: un hecho que alguien debe conocer. Empresa, destino (una persona o un rol), tipo, texto, enlace y fecha.
- **Lectura de aviso**: qué persona leyó qué aviso y cuándo.
- **Complejo del cliente**: los complejos donde un cliente reservó o que marcó como favoritos; sirve para el historial y los favoritos sin buscar en todos los complejos.
- **Cambio de correo pendiente**: correo nuevo, enlace de un solo uso y vencimiento.
- **Recordatorio enviado**: marca en la reserva de que ya se avisó para ese horario.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un aviso aparece en la campana de quien lo recibe en menos de 2 segundos desde el hecho, con la pantalla abierta.
- **SC-002**: La campana abre en menos de 1 segundo con 10 000 avisos guardados en el complejo.
- **SC-003**: El historial de un cliente con reservas en 10 complejos carga en menos de 2 segundos.
- **SC-004**: El 100 % de los turnos pagados con correo reciben exactamente un recordatorio en la prueba de la tarea (0 duplicados en 3 ejecuciones seguidas).
- **SC-005**: Tras eliminar una cuenta, 0 datos personales del cliente (nombre, DNI, correo, celular) quedan visibles en las pantallas de los complejos, y los totales de sus reportes no cambian.
- **SC-006**: Ninguna persona ve avisos de otro complejo ni de otro rol (prueba de cada rol contra cada tipo de aviso).
- **SC-007**: Las pantallas nuevas pasan la revisión automática de accesibilidad sin errores.

## Assumptions

- Los avisos de cada complejo se guardan en la base de ese complejo; el cliente ve en la campana los avisos del complejo donde está.
- La lista de complejos de cada cliente se guarda una sola vez en la base común al hacer su primera reserva (o al marcar un favorito), para no consultar todos los complejos en cada pedido; para reservas anteriores a esta feature se llena una vez con una migración.
- El celular es un dato de la cuenta del cliente (uno para todos los complejos); el cliente de mostrador sigue teniendo su propio celular en cada complejo.
- La eliminación de cuenta es inmediata (dentro del plazo de 30 días de RNF-PRI-03) y no se puede deshacer.
- El archivo de datos se descarga en formato JSON, legible y completo; no se envía por correo.
- La tarea de recordatorios usa la tarea programada que ya corre cada minuto.
- El correo de recordatorio usa la marca del complejo y su dirección para "Cómo llegar".
- El Admin Global no tiene campana en esta feature (su panel es otra feature).
