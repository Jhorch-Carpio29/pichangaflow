# Feature Specification: Configuración del complejo y canchas

**Feature Branch**: `005-configuracion-complejo`

**Created**: 2026-12-03

**Status**: Implementada

**Input**: User description: "005 Configuración del complejo y canchas (módulo M2, Admin de empresa): perfil y marca, canchas, plano, horarios, tarifas, feriados, bloqueos, políticas y medios de pago. Los datos quedan listos para la página pública sin cuenta (RF-RES-12)."

**Requisitos que cubre**: RF-CFG-01, RF-CFG-02, RF-CFG-03, RF-CFG-04, RF-CFG-05, RF-CFG-06, RF-CFG-07, RF-CFG-09, RF-CFG-10, RF-EXT-03, RNF-SEG-06.

**Fuera de alcance**: RF-CFG-08 (hecho en la 003), RF-CFG-11 cochera (con M7), RF-CFG-12 chatbot (con M13), RF-CFG-13 promociones (después), la disponibilidad en vivo y la reserva (con M8).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - El admin da identidad a su complejo (Priority: P1)

El Admin de empresa sube su logo, elige el color de su marca y completa el perfil público: nombre comercial, dirección con su punto en el mapa, teléfono, WhatsApp, horario de atención, servicios y fotos. Desde ese momento, el ingreso, el menú y los correos del complejo usan su logo y su color en lugar de las iniciales.

**Why this priority**: Es lo primero que ve un jugador y lo que hace que el sistema se sienta propio del complejo.

**Independent Test**: Subir un logo y un color, guardar el perfil y comprobar que el ingreso del complejo y un correo de invitación muestran esa marca.

**Acceptance Scenarios**:

1. **Given** el admin en "Perfil del complejo", **When** sube un logo y elige un color, **Then** ve una vista previa y, al guardar, el ingreso del complejo los muestra.
2. **Given** un color con poco contraste sobre blanco, **When** lo elige, **Then** el sistema avisa y lo oscurece lo justo para que el texto se lea.
3. **Given** una imagen de otro tipo o demasiado pesada, **When** la sube, **Then** ve un mensaje claro y nada se guarda.
4. **Given** una dirección, **When** marca el punto en el mapa, **Then** se guardan sus coordenadas junto a la dirección.
5. **Given** un complejo sin logo, **When** se muestra su marca, **Then** se usan sus iniciales como hasta ahora.

---

### User Story 2 - El admin registra sus canchas y arma el plano (Priority: P1)

El admin crea sus canchas con nombre, deporte, superficie, si es techada, capacidad y fotos. Luego las acomoda en el plano del complejo arrastrándolas, tal como están en la realidad. Puede poner una cancha en mantenimiento o desactivarla.

**Why this priority**: Sin canchas no hay nada que reservar, y el plano es el mapa en vivo de las reservas.

**Independent Test**: Crear tres canchas, ubicarlas en el plano, recargar y ver que siguen en su lugar.

**Acceptance Scenarios**:

1. **Given** el admin, **When** crea una cancha válida, **Then** aparece en la lista y en el plano.
2. **Given** el plano, **When** arrastra una cancha y guarda, **Then** su posición se conserva al volver.
3. **Given** el plano, **When** usa el teclado para mover una cancha, **Then** se mueve igual que con el ratón.
4. **Given** una cancha, **When** la pone en mantenimiento, **Then** sigue en el plano en gris; **When** la desactiva, **Then** deja de mostrarse al público.
5. **Given** dos canchas, **When** intenta darles el mismo nombre, **Then** ve un mensaje claro.

---

### User Story 3 - El admin define horarios y tarifas (Priority: P1)

El admin indica a qué hora abre y cierra cada día, la duración del turno (60 o 90 minutos) y los precios de cada cancha por día y franja horaria, con un precio especial para feriados.

**Why this priority**: El horario y el precio deciden qué turnos existen y cuánto cuestan.

**Independent Test**: Configurar horario y tarifas, y comprobar la lista de turnos con su precio para un día normal y un feriado.

**Acceptance Scenarios**:

1. **Given** lunes de 08:00 a 23:00 con turnos de 60 minutos, **When** guarda, **Then** el lunes tiene 15 turnos.
2. **Given** una tarifa de S/ 60 de 08:00 a 18:00 y S/ 90 de 18:00 a 23:00, **When** consulta el turno de 19:00, **Then** cuesta S/ 90.
3. **Given** dos franjas que se cruzan, **When** guarda, **Then** el sistema lo impide y marca el cruce.
4. **Given** un turno sin tarifa, **When** se muestra, **Then** aparece como "sin precio" y no se podrá reservar.
5. **Given** un día marcado como cerrado, **When** se consulta, **Then** no tiene turnos.
6. **Given** un feriado con precio especial, **When** se consulta un turno de ese día, **Then** usa el precio de feriado.

---

### User Story 4 - Feriados, cierres y bloqueos (Priority: P2)

Los feriados del Perú se cargan solos cada año. El admin decide si abre o cierra cada feriado, agrega sus propias fechas de cierre y bloquea horarios puntuales de una cancha o de todo el complejo por mantenimiento.

**Why this priority**: Evita reservas en días o en horas en que no se puede jugar.

**Independent Test**: Ver los feriados del año, cerrar uno, bloquear una cancha dos horas y comprobar que esos turnos quedan bloqueados.

**Acceptance Scenarios**:

1. **Given** un año nuevo, **When** corre la carga automática, **Then** aparecen sus feriados nacionales sin repetirse.
2. **Given** que el servicio de feriados no responde, **When** falla la carga, **Then** se reintenta más tarde y el admin puede agregar fechas a mano.
3. **Given** un feriado, **When** el admin lo marca como cerrado, **Then** ese día no tiene turnos.
4. **Given** un bloqueo de 14:00 a 16:00 en la cancha 1, **When** se consulta ese día, **Then** esos turnos aparecen bloqueados con su motivo.
5. **Given** un bloqueo con fin antes del inicio, **When** guarda, **Then** ve un mensaje claro.

---

### User Story 5 - Políticas y medios de pago (Priority: P2)

El admin ajusta sus reglas: tiempo de separación, aviso por pago sin verificar, anticipación mínima y máxima para reservar, plazo de cancelación con devolución y, para eventos, el adelanto y el plazo para pagarlo. También registra su QR de Yape o Plin, el número y el titular.

**Why this priority**: Las reservas y los pagos que vienen después leen estas reglas.

**Independent Test**: Cambiar las políticas, subir un QR y comprobar que se guardan con sus valores.

**Acceptance Scenarios**:

1. **Given** un complejo nuevo, **When** abre "Políticas", **Then** ve los valores por defecto (separación 5 min, aviso 30 min).
2. **Given** una anticipación mínima mayor que la máxima, **When** guarda, **Then** el sistema lo impide.
3. **Given** el admin, **When** sube el QR de Yape con número y titular, **Then** queda activo como medio de pago.
4. **Given** un medio de pago, **When** lo desactiva, **Then** deja de ofrecerse sin perder sus datos.

---

### User Story 6 - El complejo se ve en su página pública (Priority: P3)

Cualquier persona, sin cuenta, abre la dirección del complejo y ve su logo, fotos, dirección con mapa y "cómo llegar", servicios, horario, canchas y precios desde. La disponibilidad por turno llega con las reservas.

**Why this priority**: Deja lista la base de RF-RES-12 y permite comprobar que todo lo configurado se ve bien.

**Independent Test**: Sin ingresar, abrir la dirección del complejo y ver los datos guardados por el admin.

**Acceptance Scenarios**:

1. **Given** un complejo configurado, **When** un visitante abre su dirección, **Then** ve su perfil, sus canchas activas y el precio desde.
2. **Given** un cambio del admin, **When** pasa un minuto como máximo, **Then** el público lo ve.
3. **Given** la página pública, **When** se revisa, **Then** no muestra datos privados como políticas internas, personal ni números de pago.

### Edge Cases

- Un cambio de horario o tarifa no cambia el precio de reservas ya hechas (regla que aplicarán las reservas).
- Desactivar una cancha con reservas futuras se permitirá solo cuando existan reservas; por ahora siempre se permite.
- Un horario que cruza la medianoche (por ejemplo, 18:00 a 01:00) se acepta y el turno de 00:00 pertenece al día siguiente.
- Si la duración del turno no encaja exacta en el horario, el último turno incompleto no se ofrece.
- El Cajero y el Garitero pueden ver canchas, horarios y bloqueos, pero no cambiarlos.
- Un admin de otra empresa nunca ve ni cambia esta configuración.
- Al borrar una foto, deja de mostrarse en todos lados.

## Requirements *(mandatory)*

### Functional Requirements

**Perfil y marca**

- **FR-001**: El Admin de empresa MUST poder editar nombre comercial, dirección, coordenadas, teléfono, WhatsApp, horario de atención, servicios (cochera, vestuarios, cafetería, otros) y una descripción corta.
- **FR-002**: El admin MUST poder subir un logo (PNG, JPG o WebP, hasta 2 MB) y elegir un color de marca. El sistema MUST garantizar contraste legible del texto sobre ese color.
- **FR-003**: El logo y el color MUST aplicarse en el ingreso, el menú del personal y los correos del complejo. Sin logo, MUST usarse las iniciales.
- **FR-004**: El admin MUST poder subir hasta 8 fotos del complejo y ordenarlas.

**Canchas y plano**

- **FR-005**: El admin MUST poder crear, editar, poner en mantenimiento, desactivar y reactivar canchas con nombre único, deporte, superficie, techada, capacidad y hasta 4 fotos.
- **FR-006**: El admin MUST poder ubicar y girar cada cancha en el plano con ratón, toque o teclado, y guardar el plano.
- **FR-007**: El plano MUST mostrar cada cancha con su estado: activa, en mantenimiento (gris) o bloqueada.

**Horarios y tarifas**

- **FR-008**: El admin MUST poder definir, por día de la semana, si abre y su hora de apertura y cierre, y la duración del turno del complejo (60 o 90 minutos).
- **FR-009**: El admin MUST poder definir tarifas por cancha, días y franja horaria, sin cruces, y un precio de feriado por cancha.
- **FR-010**: El sistema MUST calcular los turnos de un día con su precio y su estado (disponible, sin precio, cerrado o bloqueado). Las reservas futuras usarán este cálculo.
- **FR-011**: El admin MUST poder copiar las tarifas de una cancha a otras.

**Feriados, cierres y bloqueos**

- **FR-012**: El sistema MUST cargar cada año los feriados nacionales del Perú sin duplicarlos y reintentar si el servicio falla (RF-EXT-03).
- **FR-013**: El admin MUST poder marcar cada feriado como abierto (con precio de feriado) o cerrado, y agregar o quitar fechas propias de cierre.
- **FR-014**: El admin MUST poder bloquear un rango de fecha y hora para una cancha o para todo el complejo, con un motivo, y quitar el bloqueo.

**Políticas y pagos**

- **FR-015**: El admin MUST poder configurar tiempo de separación, aviso por pago sin verificar, anticipación mínima y máxima, plazo de cancelación con devolución, porcentaje de adelanto y plazo de pago de eventos, con valores por defecto y límites válidos.
- **FR-016**: El admin MUST poder registrar Yape y Plin con imagen del QR, número y titular, y activarlos o desactivarlos. Culqi queda como opción visible solo en la demo.

**Acceso, público y rendimiento**

- **FR-017**: Solo el Admin de empresa MUST poder cambiar la configuración. El Cajero y el Garitero MUST poder ver canchas, horarios y bloqueos (RNF-SEG-06).
- **FR-018**: La página pública del complejo MUST mostrar sin cuenta el perfil, las fotos, el mapa, las canchas activas y el precio desde, y nunca datos privados.
- **FR-019**: Los cambios del admin MUST verse en la página pública en 60 segundos como máximo.
- **FR-020**: Cada cambio de configuración MUST quedar registrado con quién y cuándo.

### Key Entities

- **Perfil del complejo**: nombre comercial, descripción, dirección, coordenadas, teléfono, WhatsApp, horario de atención, servicios, logo, color y fotos.
- **Cancha**: nombre, deporte, superficie, techada, capacidad, fotos, estado y posición en el plano (x, y, giro).
- **Horario de operación**: día de la semana, abre o no, apertura y cierre; duración del turno del complejo.
- **Tarifa**: cancha, días, franja horaria y precio; precio de feriado por cancha.
- **Feriado o cierre**: fecha, nombre, origen (nacional o propio) y si abre.
- **Bloqueo**: cancha o todo el complejo, inicio, fin y motivo.
- **Políticas**: los tiempos, plazos y porcentajes de FR-015.
- **Medio de pago**: tipo (Yape, Plin, Culqi), QR, número, titular y estado.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un admin configura un complejo nuevo (perfil, 3 canchas, plano, horario y tarifas) en menos de 15 minutos.
- **SC-002**: El 100 % de los turnos calculados en las pruebas tiene el precio y el estado correctos, incluidos feriados, cierres, bloqueos y horarios que cruzan la medianoche.
- **SC-003**: Los cambios se ven en la página pública en 60 segundos como máximo.
- **SC-004**: La página pública del complejo carga en menos de 2 segundos en un celular con 4G.
- **SC-005**: En la prueba "cada rol contra cada ruta", 0 cambios de configuración hechos por un rol sin permiso.
- **SC-006**: Todas las pantallas nuevas, incluido el plano, pasan la revisión de accesibilidad en computadora y celular.

## Assumptions

- La duración del turno es una sola para todo el complejo.
- La moneda es el sol peruano y los precios usan dos decimales.
- Los feriados nacionales abren por defecto con precio de feriado; el admin decide cerrarlos.
- Las fotos se reducen y comprimen al subirlas. Logos, fotos y QR se pueden ver por enlace; el QR solo se mostrará al cliente al pagar.
- El plano se edita mejor en computadora; en celular se puede ver y ajustar con toques.
- El mapa de ubicación usa un servicio sin tarjeta; "cómo llegar" abre la aplicación de mapas del teléfono.
- La disponibilidad en vivo, la separación y el pago llegan con la feature de reservas.
