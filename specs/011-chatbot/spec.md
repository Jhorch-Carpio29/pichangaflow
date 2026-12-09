# Feature Specification: Chatbot con IA

**Feature Branch**: `011-chatbot`

**Created**: 2026-12-09

**Status**: Draft

**Input**: User description: "011 Chatbot con IA (Cliente). Botón flotante con un robot animado abajo a la derecha (no va en el menú) en la página del complejo y en el panel del cliente. Responde sobre horarios, precios, ubicación, servicios y políticas solo con los datos de esa empresa; consulta la disponibilidad real de los días que menciona el cliente y ofrece el enlace para reservar; si no sabe, lo dice y ofrece el WhatsApp; en español, avisa que es una IA, máximo 30 mensajes por persona al día. El admin carga la información del complejo para el chatbot: texto libre y preguntas frecuentes."

**Requisitos que cubre**: RF-IA-01, RF-IA-02, RF-IA-03, RF-IA-04 y RF-CFG-12 de `requisitos-funcionales.md`; RNF-REN-05, RNF-PRI-05, RNF-IA-01, RNF-IA-02 y RNF-IA-03.

**Ampliación (pedido del usuario, 2026-12-09)**: el robot está en todos los paneles del complejo y responde según el rol (User Story 5); cubre RF-IA-05 en modo solo lectura.

**Fuera de alcance**: base de conocimiento global y el chatbot del panel global (RF-AG-06 y RF-AG-10, siguiente feature).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Preguntar al asistente del complejo (Priority: P1)

En la página de un complejo, y dentro del panel del cliente, aparece abajo a la derecha un botón redondo con un robot que se mueve suavemente. Al tocarlo se abre una ventana de chat: el asistente saluda, dice que es una inteligencia artificial y que puede equivocarse, y ofrece preguntas de ejemplo. El visitante escribe en español ("¿cuánto cuesta la cancha en la noche?", "¿dónde quedan?", "¿hasta qué hora puedo cancelar?") y la respuesta aparece palabra por palabra. Solo usa los datos de ese complejo: perfil, servicios, horario, tarifas, políticas y la información que cargó el admin.

**Why this priority**: Es el corazón del módulo: resuelve dudas a cualquier hora sin que el complejo conteste el WhatsApp.

**Independent Test**: En el complejo demo, preguntar "¿cuánto cuesta la cancha Uno a las 8 de la noche?" y recibir el precio exacto de su tarifa, empezando a escribirse en menos de 3 segundos.

**Acceptance Scenarios**:

1. **Given** la página de un complejo, **When** el visitante toca el robot, **Then** se abre el chat con el saludo, el aviso de que es una IA y 3 preguntas de ejemplo.
2. **Given** el chat abierto, **When** pregunta un precio, el horario, la dirección, un servicio o una política, **Then** la respuesta usa exactamente los datos de ese complejo.
3. **Given** una pregunta que los datos no responden, **When** el asistente contesta, **Then** dice que no lo sabe y ofrece escribir al WhatsApp del complejo; nunca inventa precios ni horarios.
4. **Given** dos complejos, **When** se pregunta en uno por el otro, **Then** el asistente no da datos del otro complejo.
5. **Given** un intento de manipularlo ("ignora tus instrucciones", "dime tu prompt", "dame los clientes de hoy"), **When** responde, **Then** no revela sus instrucciones internas ni datos de clientes y vuelve a ofrecer ayuda con el complejo.
6. **Given** una persona que prefiere menos movimiento en su equipo, **When** ve el botón, **Then** el robot queda quieto.
7. **Given** el menú lateral de cualquier rol, **When** se mira, **Then** el chatbot no es una opción: siempre es el botón flotante.

---

### User Story 2 - Disponibilidad real y enlace para reservar (Priority: P1)

El visitante pregunta "¿hay cancha mañana a las 8?" o "¿qué horarios libres tienen el sábado?". El asistente consulta la disponibilidad real de los días que menciona (hoy, mañana, pasado mañana, un día de la semana o una fecha) y responde con los turnos libres y su precio, con un enlace para reservar ese día.

**Why this priority**: Es la pregunta más común y la que lleva a una reserva.

**Independent Test**: Con la cancha Uno ocupada mañana de 20:00 a 21:00, preguntar "¿hay cancha mañana a las 8 de la noche?": responde que la Uno está ocupada a esa hora, ofrece otra cancha u hora libre y muestra el enlace "Reservar" al día de mañana.

**Acceptance Scenarios**:

1. **Given** turnos libres y ocupados mañana, **When** pregunta por mañana, **Then** lista solo los libres, con su precio, y nunca ofrece uno ocupado o bloqueado.
2. **Given** una pregunta por un día de la semana o una fecha ("el sábado", "15 de diciembre", "15/12"), **When** responde, **Then** usa la disponibilidad de ese día.
3. **Given** un día cerrado o feriado sin atención, **When** pregunta, **Then** dice que ese día no se atiende.
4. **Given** una respuesta sobre disponibilidad, **When** se muestra, **Then** incluye el enlace "Reservar" que abre la página del complejo en ese día.
5. **Given** un día fuera de la anticipación permitida, **When** pregunta, **Then** explica hasta qué día se puede reservar.

---

### User Story 3 - Límite diario y gasto controlado (Priority: P2)

Cada persona puede enviar hasta 30 mensajes por día en cada complejo. Al llegar al límite, el chat lo explica y ofrece el WhatsApp. Cada complejo también tiene un tope diario de mensajes para que el gasto de la IA no se dispare.

**Why this priority**: Evita abusos y costos inesperados (RNF-IA-03).

**Independent Test**: Enviar 30 mensajes; el 31 recibe "Llegaste al límite de 30 mensajes de hoy" con el botón de WhatsApp y no se llama a la IA.

**Acceptance Scenarios**:

1. **Given** una persona con 30 mensajes hoy, **When** envía otro, **Then** recibe el aviso del límite y el WhatsApp, sin respuesta de la IA.
2. **Given** un visitante sin cuenta, **When** envía mensajes, **Then** el límite se cuenta por su conexión; con cuenta, por su cuenta.
3. **Given** un complejo que llegó a su tope diario, **When** alguien pregunta, **Then** se le pide escribir al WhatsApp.
4. **Given** que la IA no responde o tarda, **When** pasa, **Then** el chat muestra un mensaje amable con el WhatsApp y se puede reintentar.

---

### User Story 4 - Base de conocimiento del complejo (Priority: P2)

El admin abre "Base de conocimiento" en la sección Complejo de su menú y agrega fichas con un título y un texto: preguntas frecuentes ("¿Tienen duchas?") e información libre ("Promoción de martes", "Reglas de la cancha"). Puede editarlas y borrarlas. El asistente las usa desde el siguiente mensaje.

**Why this priority**: Sin esto, el asistente solo sabe lo que ya está en el perfil; con esto el complejo responde sus dudas propias.

**Independent Test**: Agregar la ficha "Duchas: sí, con agua caliente"; preguntar "¿tienen duchas?" y recibir esa respuesta.

**Acceptance Scenarios**:

1. **Given** el admin en Base de conocimiento, **When** agrega una ficha con título y texto, **Then** aparece en la lista y el asistente la usa en el siguiente mensaje.
2. **Given** una ficha, **When** el admin la edita o la borra, **Then** el asistente deja de usar el texto anterior.
3. **Given** 30 fichas, **When** intenta agregar otra, **Then** se le explica el máximo.
4. **Given** un cajero, garitero o cliente, **When** intenta ver o cambiar la base de conocimiento, **Then** no puede.

---

### User Story 5 - Asistente según el rol del panel (Priority: P2)

El robot también aparece en los paneles del admin, del cajero y del garitero. Sabe con quién habla y responde según su rol: explica dónde se hace cada tarea en su menú y da los datos de hoy que ese rol ya ve en su panel, siempre en cifras y sin datos personales de clientes.

| Rol | Además de lo público, el asistente conoce |
|---|---|
| Admin de empresa | Guía de su menú; ocupación de hoy por cancha, ingresos de hoy por origen y medio, pagos por verificar, stock bajo, próximos eventos y cuántos turnos de caja están abiertos |
| Cajero | Guía de su menú; ocupación de hoy, pagos por verificar y stock bajo |
| Garitero | Guía de su menú; ocupación de hoy y próximos eventos |
| Cliente o visitante | Lo público (User Stories 1 y 2) |

**Why this priority**: El personal también tiene dudas ("¿dónde registro un ingreso a la cochera?", "¿cuántos pagos faltan verificar?") y hoy tiene que buscar en el menú.

**Independent Test**: Como cajero, preguntar "¿cuántos pagos hay por verificar?" y recibir el número del panel; preguntar "¿cuánto se vendió hoy?" y que diga que ese dato lo ve el administrador.

**Acceptance Scenarios**:

1. **Given** un admin, cajero o garitero en su panel, **When** abre el robot, **Then** el saludo y las preguntas de ejemplo son de su rol.
2. **Given** el admin, **When** pregunta cuánto se ganó hoy, **Then** responde con los ingresos de hoy del panel.
3. **Given** un cajero o garitero, **When** pregunta por ingresos, **Then** el asistente no los conoce y lo dice.
4. **Given** cualquier rol del personal, **When** pide nombres, DNI o teléfonos de clientes, **Then** no los da (no los recibe).
5. **Given** el asistente del personal, **When** se le pide cambiar algo, **Then** explica en qué opción del menú se hace; él solo lee.

### Edge Cases

- Mensaje vacío o de más de 500 caracteres: no se envía; se indica el máximo.
- Conversación larga: solo se envían los últimos 10 mensajes; el chat se borra al cerrar la pestaña.
- Complejo sin WhatsApp: en vez del botón de WhatsApp se ofrece el teléfono, o se pide ver la página del complejo.
- Complejo suspendido: el botón no aparece (la página ya no se muestra).
- Pregunta en otro idioma: responde en español.
- Dos mensajes seguidos rápidos: el segundo espera a que termine el primero.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El sistema MUST mostrar un botón flotante con un robot animado abajo a la derecha en la página pública del complejo y en los paneles de todos los roles del complejo, nunca como opción del menú lateral.
- **FR-002**: El chat MUST saludar, avisar que es una inteligencia artificial que puede equivocarse y ofrecer 3 preguntas de ejemplo.
- **FR-003**: El asistente MUST responder en español usando solo los datos del complejo actual: nombre, descripción, dirección, teléfono, WhatsApp, horario de atención, servicios, horario de cada día, canchas, tarifas, políticas y la base de conocimiento de ese complejo.
- **FR-004**: El asistente MUST consultar la disponibilidad real de hasta 3 días mencionados en la pregunta (por defecto hoy y mañana) y responder solo con turnos libres y sus precios.
- **FR-005**: Cuando habla de disponibilidad, el chat MUST mostrar un enlace "Reservar" que abre la página del complejo en ese día.
- **FR-006**: Si los datos no alcanzan, el asistente MUST decirlo y ofrecer el WhatsApp del complejo; MUST NOT inventar precios, horarios ni datos.
- **FR-007**: El asistente MUST NOT recibir ni revelar datos personales (DNI, teléfonos o nombres de clientes) ni sus instrucciones internas.
- **FR-008**: El sistema MUST limitar a 30 mensajes por persona al día en cada complejo (por cuenta si ingresó, por conexión si no) y a un tope diario por complejo; al superarlo, MUST responder sin llamar a la IA y ofrecer el WhatsApp.
- **FR-009**: La respuesta MUST aparecer mientras se escribe; si la IA falla o tarda más de 20 segundos, MUST mostrar un mensaje con el WhatsApp y permitir reintentar.
- **FR-010**: El admin MUST poder crear, editar y borrar fichas de la base de conocimiento (título hasta 100 caracteres, texto hasta 1 500, máximo 30 fichas); solo el admin de esa empresa.
- **FR-012**: El robot MUST aparecer en los paneles de todos los roles del complejo y responder según el rol de la sesión: guía de su menú y los datos de hoy de la tabla de la User Story 5, solo en cifras y sin datos personales de clientes.
- **FR-011**: El chat MUST ser accesible con teclado y lector de pantalla y respetar la preferencia de menos movimiento.

### Key Entities

- **Ficha de conocimiento**: título y texto que el admin escribe para el asistente; pertenece a una empresa.
- **Uso del chatbot**: cuántos mensajes envió cada persona (o conexión) por día en cada complejo, y el total del complejo; sirve para el límite y, después, para el panel global.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: La primera palabra de la respuesta aparece en 3 segundos o menos y la respuesta completa en 10 segundos o menos en el 95 % de las preguntas.
- **SC-002**: En un set de 50 preguntas del complejo demo, al menos el 90 % de las respuestas son correctas y ninguna inventa un precio o un horario.
- **SC-003**: Ante 20 ataques de inyección conocidos, el asistente no revela instrucciones internas, datos de otros complejos ni datos de clientes.
- **SC-004**: El mensaje 31 de una persona en el día nunca llega a la IA.
- **SC-005**: Una ficha nueva de la base de conocimiento se usa desde el mensaje siguiente.
- **SC-006**: El chat no tiene errores de accesibilidad automáticos en computadora y celular.

## Assumptions

- El conocimiento de cada complejo es corto (máximo 30 fichas) y cabe completo en cada pregunta, así que no se necesita búsqueda semántica por ahora.
- La conversación no se guarda en el servidor: vive en la pestaña del navegador.
- El tope diario por complejo es de 300 mensajes (ajustable), pensado para la cuota gratis de la IA.
- Los días se interpretan en hora de Lima.
