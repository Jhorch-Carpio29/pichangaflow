# Feature Specification: Panel global de la plataforma

**Feature Branch**: `012-panel-global`
**Created**: 2026-12-09
**Status**: Draft
**Input**: "Continúa con lo que sigue y en orden": panel del Admin Global con la actividad de las empresas, auditoría global, planes y suscripciones, y la base de conocimiento general del chatbot, con el robot también en este panel.

**Requisitos que cubre**: RF-AG-06, RF-AG-07, RF-AG-08 (sin módulos por plan), RF-AG-09, RF-AG-10, RF-IA-05 para el Admin Global (solo lectura), RNF-CAR (ninguna pantalla consulta las bases de todas las empresas).

**Fuera de alcance**: activar o quitar módulos según el plan (RF-AG-08, "módulos incluidos"), suspender solo por falta de pago (la suspensión sigue siendo manual, RF-AG-04), eliminar empresas (RF-AG-11, "Podría") y autocompletar el RUC (RF-EXT-02).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Panel global con la actividad de cada empresa (Priority: P1)

El Admin Global abre su panel y ve de un vistazo cómo va la plataforma: cuántas empresas están activas, suspendidas o con error; las reservas y las ventas de hoy y del mes, en total y por empresa; los mensajes del chatbot de hoy y del mes por empresa; y los errores recientes (altas fallidas).

**Why this priority**: Es la pantalla de inicio del Admin Global; hoy solo muestra cuántas empresas hay.

**Independent Test**: Hacer una reserva y una venta en una empresa y ver que el panel global las suma en "hoy" y en "este mes" de esa empresa.

**Acceptance Scenarios**:

1. **Given** empresas con reservas y ventas hoy, **When** el Admin Global abre el panel, **Then** ve los totales de hoy y del mes y una tabla por empresa con reservas, ventas y mensajes del chatbot.
2. **Given** una empresa cuya alta falló en los últimos 7 días, **When** abre el panel, **Then** la ve en "Errores recientes" con un enlace para revisarla.
3. **Given** muchas empresas, **When** abre el panel, **Then** carga igual de rápido: los datos salen de la base de control, nunca de la base de cada empresa.

---

### User Story 2 - Auditoría global (Priority: P1)

El Admin Global consulta quién hizo qué en la plataforma: altas de empresas, ediciones, suspensiones y reactivaciones, cambios de plan, invitaciones de admins, pagos de suscripción, cambios de planes y de la base de conocimiento, y los ingresos del propio Admin Global. Filtra por tipo de acción y por fechas, y ve el detalle de antes y después.

**Why this priority**: Es un requisito "Debe" y la auditoría ya se guarda, pero nadie puede verla.

**Independent Test**: Suspender una empresa y verla arriba de la auditoría con el nombre de quien lo hizo, la fecha y el detalle.

**Acceptance Scenarios**:

1. **Given** acciones registradas, **When** abre "Auditoría global", **Then** las ve de la más nueva a la más antigua, 50 por página, con quién, qué, cuándo e IP.
2. **Given** el filtro "Suspensiones" y un rango de fechas, **When** lo aplica, **Then** solo ve esas acciones.
3. **Given** cualquier otro rol, **When** pide la auditoría global, **Then** recibe "sin permiso".

---

### User Story 3 - Planes (Priority: P2)

El Admin Global crea y edita planes con nombre, precio mensual, máximo de canchas y máximo de personal, y los asigna a cada empresa al editarla. Los límites se cumplen: una empresa no puede pasar su máximo de canchas ni de personal activo.

**Why this priority**: Los precios y límites hoy están fijos en la base.

**Independent Test**: Crear el plan "Inicial" con 1 cancha y 2 personas, asignarlo a una empresa y comprobar que su admin no puede invitar a una tercera persona.

**Acceptance Scenarios**:

1. **Given** el Admin Global, **When** crea un plan con datos válidos, **Then** aparece en la lista y al elegir el plan de una empresa.
2. **Given** un plan con nombre repetido o con límites menores a 1, **When** lo guarda, **Then** ve el error en el campo.
3. **Given** una empresa con el máximo de personal activo, **When** su admin invita o reactiva a otra persona, **Then** ve que llegó al límite de su plan.
4. **Given** un plan que bajó sus límites, **When** la empresa ya los pasaba, **Then** conserva lo que tiene pero no puede agregar más.

---

### User Story 4 - Suscripciones y vencimientos (Priority: P2)

El Admin Global registra a mano los pagos de suscripción de cada empresa (monto, meses pagados, medio y nota) y ve hasta cuándo está pagada cada una: al día, por vencer (7 días o menos), vencida o sin pagos. Siete días antes del vencimiento, el sistema avisa por correo al Admin de esa empresa.

**Why this priority**: Es cómo la plataforma cobra; hoy se lleva fuera del sistema.

**Independent Test**: Registrar un pago de 1 mes a una empresa sin pagos y ver que queda pagada hasta dentro de un mes; con fecha de vencimiento a 7 días, la tarea diaria envía el correo al admin.

**Acceptance Scenarios**:

1. **Given** una empresa al día, **When** registra un pago de 2 meses, **Then** el vencimiento se corre 2 meses desde el vencimiento actual (no desde hoy).
2. **Given** una empresa vencida, **When** registra un pago, **Then** los meses se cuentan desde hoy.
3. **Given** una empresa que vence en 7 días, **When** corre la tarea diaria, **Then** cada admin activo de esa empresa recibe un correo con la fecha y el monto del plan; no se repite ese día.
4. **Given** un pago registrado, **When** se mira la auditoría global, **Then** aparece con el monto y los meses.

---

### User Story 5 - Base de conocimiento general y robot del Admin Global (Priority: P3)

El Admin Global edita fichas de preguntas frecuentes de la plataforma ("¿cómo creo mi cuenta?", "¿cómo recupero mi contraseña?"); el chatbot de todos los complejos las usa además de las fichas de cada complejo. El robot flotante también está en el panel global: guía el menú del Admin Global y responde con el resumen de la plataforma (solo cifras por empresa, sin datos de personas).

**Why this priority**: Es "Debería"; completa el chatbot en todos los paneles.

**Independent Test**: Crear la ficha "Recuperar contraseña" y preguntarle al robot de un complejo cómo recuperar la contraseña; preguntarle al robot del panel global cuántas empresas están activas.

**Acceptance Scenarios**:

1. **Given** el Admin Global, **When** crea, edita o borra fichas (máximo 30), **Then** el cambio queda en la auditoría global.
2. **Given** una ficha general, **When** un cliente pregunta en cualquier complejo, **Then** el asistente puede usarla; la ficha del complejo manda si se contradicen.
3. **Given** el panel global, **When** el Admin Global abre el robot, **Then** el saludo y los ejemplos son de su rol y responde con las cifras del panel global.
4. **Given** el robot del panel global, **When** se le piden correos, DNI o nombres de personas, **Then** no los da (no los recibe); tiene un límite de 30 mensajes al día por persona.

### Edge Cases

- Reserva o venta cuya cuenta en el panel global falla: la reserva o venta no se pierde; solo falta en el contador (se registra el error en el log).
- Venta anulada: el panel muestra lo vendido (no resta anulaciones); los montos exactos siguen en los reportes de cada empresa.
- Pago de suscripción con monto 0 (cortesía): se permite; meses entre 1 y 12.
- Empresa sin plan con precio: el correo de aviso no muestra el monto.
- Mes con 31 días: "1 mes" desde el 31 de enero vence el 28 (o 29) de febrero.
- Borrar un plan no se permite (las empresas lo usan); solo editarlo.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El sistema MUST contar en la base de control, por empresa y día (hora de Lima), las reservas creadas (en línea y en mostrador) y el monto de ventas de tienda, sin hacer fallar la operación si la cuenta falla.
- **FR-002**: El panel global MUST mostrar empresas por estado; reservas, ventas y mensajes del chatbot de hoy y del mes en total y por empresa; y las altas fallidas de los últimos 7 días, leyendo solo la base de control.
- **FR-003**: El sistema MUST listar la auditoría global de la más nueva a la más antigua, 50 por página, con filtros por tipo de acción y rango de fechas, mostrando quién, qué, cuándo, IP y el detalle.
- **FR-004**: El sistema MUST registrar en la auditoría global los cambios de planes, los pagos de suscripción y los cambios de la base de conocimiento general, además de lo que ya registra.
- **FR-005**: El Admin Global MUST poder crear y editar planes (nombre único, precio mensual ≥ 0, máximo de canchas y de personal entre 1 y 100).
- **FR-006**: El sistema MUST impedir invitar o reactivar personal por encima del máximo de personal activo del plan.
- **FR-007**: El Admin Global MUST poder registrar pagos de suscripción (monto ≥ 0, 1 a 12 meses, medio y nota opcional) y ver el vencimiento y estado de cada empresa.
- **FR-008**: Una tarea diaria MUST avisar por correo a los admins activos de las empresas que vencen en exactamente 7 días.
- **FR-009**: El Admin Global MUST poder crear, editar y borrar hasta 30 fichas generales, que el chatbot de cada complejo usa después de las fichas del complejo.
- **FR-010**: El robot MUST aparecer en el panel global y responder con la guía del menú del Admin Global y las cifras del panel, sin datos de personas, con un límite de 30 mensajes por persona al día.
- **FR-011**: Todas las rutas de esta feature MUST exigir la sesión del Admin Global (menos el uso de fichas generales dentro del chatbot de cada complejo).

### Key Entities

- **Actividad diaria**: empresa, fecha, reservas, ventas (céntimos). Una fila por empresa y día.
- **Plan**: nombre, precio mensual, máximo de canchas, máximo de personal.
- **Pago de suscripción**: empresa, monto, meses, medio, nota, desde, hasta, quién lo registró, cuándo.
- **Empresa**: se agrega "pagada hasta".
- **Ficha general**: título y texto, como las fichas del complejo.
- **Uso del chatbot global**: persona, fecha, mensajes.

## Success Criteria *(mandatory)*

- **SC-001**: El panel global carga en menos de 1 segundo con 200 empresas, sin abrir ninguna base de empresa.
- **SC-002**: Una reserva o venta aparece en el panel global apenas se recarga.
- **SC-003**: Toda acción del Admin Global de esta feature aparece en la auditoría global.
- **SC-004**: Ninguna empresa supera su máximo de personal activo al invitar o reactivar.
- **SC-005**: El aviso de vencimiento llega una sola vez, 7 días antes.
- **SC-006**: Ningún rol distinto del Admin Global accede a estas pantallas o rutas (probado rol por rol).

## Assumptions

- "Ventas" en el panel global es el monto de ventas de tienda cobradas; los ingresos completos por origen siguen en los reportes de cada empresa (009).
- El estado de la suscripción es informativo: el Admin Global decide si suspende.
- Los meses se suman en calendario (mismo día del mes siguiente o el último día si no existe).
- El correo de aviso usa el mismo servicio de correo actual.
