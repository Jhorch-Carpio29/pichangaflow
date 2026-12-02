# Feature Specification: Personal, clientes y roles

**Feature Branch**: `003-personal-y-roles`

**Created**: 2026-12-01

**Status**: Implementada

**Input**: User description: "Funcionalidad 003: personal y demás roles. El Admin de empresa invita a su cajero y garitero; el cliente crea su cuenta; los 5 roles entran a su panel con su menú."

**Requisitos que cubre**: RF-AG-01 (invitación del admin), RF-AG-05, RF-CFG-08 (sin autocompletar el DNI), RF-ACC-01 (sin Turnstile), RF-ACC-02, RF-ACC-03, RF-ACC-04, RF-ACC-05, RNF-SEG-03, RNF-SEG-06, RNF-PRI-01, RNF-PRI-04.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Cada rol entra a su propio panel (Priority: P1)

El Admin de empresa, el Cajero y el Garitero entran por la dirección de su complejo y ven solo el menú de su rol. El cliente entra a su cuenta. Nadie ve opciones ni datos que no le corresponden.

**Why this priority**: Todos los módulos siguientes se construyen sobre este acceso por rol.

**Independent Test**: Ingresar con un usuario de cada rol y comprobar su menú y sus permisos.

**Acceptance Scenarios**:

1. **Given** un cajero de "canchaslima", **When** ingresa en su dirección, **Then** ve el menú del cajero y no el del admin.
2. **Given** ese cajero, **When** intenta ingresar en la dirección de otra empresa, **Then** entra solo como cliente, sin permisos de personal.
3. **Given** un usuario de un rol, **When** abre una pantalla de otro rol, **Then** vuelve a su inicio.
4. **Given** una empresa suspendida, **When** su personal intenta ingresar, **Then** ve un aviso claro y no entra.

---

### User Story 2 - El admin invita y gestiona a su personal (Priority: P1)

El Admin de empresa registra a su cajero o garitero con nombre, correo y DNI. La persona recibe una invitación, crea su contraseña y entra. El admin puede desactivarla, y su sesión se cierra al instante.

**Why this priority**: Sin personal, nadie atiende la caja ni la puerta.

**Independent Test**: Invitar a un cajero, aceptar la invitación, ingresar y luego desactivarlo.

**Acceptance Scenarios**:

1. **Given** el admin, **When** registra a un cajero, **Then** se envía una invitación que vence en 7 días.
2. **Given** la invitación, **When** la persona crea su contraseña, **Then** puede ingresar con su rol.
3. **Given** un enlace de invitación usado o vencido, **When** se abre, **Then** se ve un aviso y se puede pedir otro.
4. **Given** personal activo con sesión abierta, **When** el admin lo desactiva, **Then** su siguiente acción le pide ingresar y ya no puede entrar.
5. **Given** un correo que ya es personal de la empresa, **When** se registra de nuevo, **Then** se ve un mensaje claro.

---

### User Story 3 - El Admin Global invita al Admin de empresa (Priority: P1)

Al crear una empresa, o después, el Admin Global indica el correo del Admin de empresa. Esa persona recibe la invitación y entra a su panel.

**Why this priority**: Cada empresa necesita a su admin para empezar a operar.

**Independent Test**: Invitar a un admin para una empresa existente y entrar con esa cuenta.

**Acceptance Scenarios**:

1. **Given** una empresa activa, **When** el Admin Global invita a su admin, **Then** se envía la invitación al correo indicado.
2. **Given** una invitación pendiente, **When** el Admin Global la reenvía, **Then** el enlace anterior deja de servir.

---

### User Story 4 - El cliente crea su cuenta (Priority: P2)

Un jugador crea su cuenta desde la página de un complejo, acepta los términos y el tratamiento de sus datos, y confirma su correo. La misma cuenta sirve en todos los complejos.

**Why this priority**: Es necesaria para reservar, que llega más adelante.

**Independent Test**: Registrarse, confirmar el correo e ingresar en otro complejo con la misma cuenta.

**Acceptance Scenarios**:

1. **Given** el formulario de registro, **When** no acepta el tratamiento de datos, **Then** no puede registrarse.
2. **Given** un registro válido, **When** termina, **Then** recibe un enlace de confirmación que vence en 24 horas.
3. **Given** un correo ya registrado, **When** intenta registrarse, **Then** el mensaje no revela si la cuenta existe.
4. **Given** una cuenta creada en un complejo, **When** ingresa en otro, **Then** entra con la misma contraseña.

---

### User Story 5 - Recuperar la contraseña y cerrar sesiones (Priority: P2)

Cualquier usuario recupera su contraseña con un enlace que vence en 30 minutos y sirve una sola vez. También puede cerrar todas sus sesiones abiertas.

**Why this priority**: Evita cuentas perdidas y protege ante un equipo olvidado abierto.

**Independent Test**: Pedir recuperación, cambiar la contraseña y comprobar que las sesiones anteriores ya no sirven.

**Acceptance Scenarios**:

1. **Given** un correo, **When** pide recuperar, **Then** el mensaje es el mismo exista o no la cuenta.
2. **Given** el enlace, **When** crea una nueva contraseña, **Then** sus demás sesiones se cierran.
3. **Given** un enlace usado o con más de 30 minutos, **When** se abre, **Then** no sirve.
4. **Given** varias sesiones, **When** elige "cerrar todas", **Then** todas terminan.

### Edge Cases

- Una cookie de un complejo no sirve en la dirección de otro.
- Un usuario puede ser personal de un complejo y cliente de otro con la misma cuenta.
- Invitar a un correo que ya tiene cuenta no cambia su contraseña: solo le agrega el rol.
- El Admin de empresa no puede desactivarse a sí mismo.
- Los enlaces y contraseñas nunca aparecen en los registros del sistema, salvo el enlace de prueba que muestra el envío local.

## Requirements *(mandatory)*

### Functional Requirements

**Ingreso por rol**

- **FR-001**: El sistema MUST permitir ingresar con correo y contraseña en la dirección de cada complejo, para personal y clientes.
- **FR-002**: El rol de personal MUST valer solo en la dirección de su empresa. En otra, la persona es cliente.
- **FR-003**: Cada sesión MUST servir solo en la dirección donde se inició.
- **FR-004**: Las sesiones del personal MUST durar 12 horas y las de clientes 30 días (RNF-SEG-03).
- **FR-005**: Cada pantalla y cada acción del back MUST validar rol y empresa (RNF-SEG-06).
- **FR-006**: Cada rol MUST ver solo su menú (RF-ACC-05). Las opciones sin pantalla muestran "Próximamente".

**Invitaciones y personal**

- **FR-007**: El Admin Global MUST poder invitar y reinvitar al Admin de empresa.
- **FR-008**: El Admin de empresa MUST poder registrar, listar, desactivar y reactivar Cajeros y Gariteros, y reenviar su invitación.
- **FR-009**: Las invitaciones MUST vencer en 7 días, servir una vez e invalidar las anteriores del mismo tipo.
- **FR-010**: Desactivar a una persona MUST cerrar sus sesiones en esa empresa al instante.

**Clientes**

- **FR-011**: El registro MUST pedir nombre, correo, contraseña de al menos 8 caracteres y aceptación de términos y datos personales (RNF-PRI-01).
- **FR-012**: La cuenta MUST confirmarse con un enlace que vence en 24 horas. Sin confirmar, puede ingresar pero no reservar.

**Recuperación y sesiones**

- **FR-013**: La recuperación MUST usar un enlace de un solo uso que vence en 30 minutos y cerrar las demás sesiones.
- **FR-014**: Todo usuario MUST poder cerrar la sesión actual o todas.
- **FR-015**: Los mensajes de registro y recuperación MUST no revelar si un correo existe.

**Correo**

- **FR-016**: Los correos MUST enviarse por un puerto propio. En local, el enlace se muestra en la consola del back; el envío real llega con el despliegue.

### Key Entities

- **Usuario**: suma DNI, celular, correo confirmado y fecha de aceptación de datos.
- **Membresía**: usuario, empresa, rol (Admin de empresa, Cajero o Garitero) y estado.
- **Token de acceso**: usuario, tipo (invitación, confirmación o recuperación), empresa, vencimiento y uso.
- **Sesión**: suma la dirección donde se inició.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: En la prueba "cada rol contra cada ruta", 0 accesos indebidos.
- **SC-002**: Un cajero invitado queda listo para trabajar en menos de 3 minutos.
- **SC-003**: Una persona desactivada pierde el acceso en su siguiente acción.
- **SC-004**: Un cliente completa su registro en menos de 2 minutos.
- **SC-005**: Ningún enlace de un solo uso funciona dos veces ni después de vencer.
- **SC-006**: Todas las pantallas nuevas pasan la revisión de accesibilidad en computadora y celular.

## Assumptions

- El DNI se escribe a mano. Su autocompletado llega con los servicios externos (RF-EXT-01).
- Turnstile y el envío real de correos se activan en el despliegue, porque necesitan el dominio.
- El cliente se registra desde la página de un complejo. El portal en el dominio principal llega con las reservas.
- La edición del perfil, el historial y la eliminación de cuenta del cliente (RF-CLI) llegan con las reservas.
- Las sesiones se revocan en la base de datos. Redis se sumará como caché cuando se configure.
