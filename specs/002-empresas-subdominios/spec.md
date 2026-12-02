# Feature Specification: Empresas y subdominios

**Feature Branch**: `002-empresas-subdominios`

**Created**: 2026-11-05

**Status**: Implementada

**Input**: User description: "Funcionalidad 002 Empresas y subdominios: el Admin Global inicia sesión de forma segura; crea empresas con nombre, RUC, subdominio y plan, y el alta prepara su base propia; lista, edita, suspende y reactiva empresas; el sistema reconoce la empresa por el subdominio, muestra su página básica y avisa si está suspendida o no existe."

**Requisitos que cubre**: RF-AG-01 (sin invitación ni autocompletado del RUC), RF-AG-02, RF-AG-03 (sin subir logo), RF-AG-04, RF-ACC-02 y RF-ACC-06 (solo para el Admin Global), RNF-MT-01, RNF-MT-02, RNF-MT-03, RNF-SEG-02, RNF-SEG-03, RNF-SEG-04, RNF-SEG-06, RNF-SEG-10.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - El Admin Global entra de forma segura (Priority: P1)

El dueño de la plataforma entra a su panel con correo y contraseña. Nadie más puede ver ni usar ese panel.

**Why this priority**: Crear empresas es una acción crítica. Ninguna ruta de administración puede existir sin protección.

**Independent Test**: Intentar entrar al panel sin sesión, con una clave errada y con la clave correcta.

**Acceptance Scenarios**:

1. **Given** una persona sin sesión, **When** abre el panel global, **Then** se le envía a la pantalla de ingreso.
2. **Given** el correo y la contraseña correctos, **When** ingresa, **Then** entra al panel global.
3. **Given** datos incorrectos, **When** intenta ingresar, **Then** ve un mensaje que no revela si el correo existe.
4. **Given** 5 intentos fallidos, **When** intenta de nuevo, **Then** queda bloqueado 15 minutos.
5. **Given** una sesión abierta, **When** cierra sesión, **Then** ya no puede usar el panel.

---

### User Story 2 - Crear una empresa lista para operar (Priority: P1)

El Admin Global registra un complejo con su nombre, RUC, subdominio y plan. Al terminar, la empresa tiene su propia base preparada y su dirección funcionando.

**Why this priority**: Es el inicio del negocio: sin empresas no hay reservas, tienda ni clientes.

**Independent Test**: Crear una empresa y abrir su subdominio.

**Acceptance Scenarios**:

1. **Given** datos válidos, **When** crea la empresa, **Then** queda activa, con base propia preparada, y su subdominio responde.
2. **Given** un subdominio ya usado o reservado (`www`, `admin`, `api`, `app`), **When** intenta guardarlo, **Then** ve un mensaje claro y no se crea nada.
3. **Given** un subdominio con mayúsculas, espacios o menos de 3 caracteres, **When** lo escribe, **Then** el formulario explica la regla.
4. **Given** un RUC que no tiene 11 dígitos o ya está registrado, **When** intenta guardarlo, **Then** ve un mensaje claro.
5. **Given** que falla la preparación de la base, **When** termina el alta, **Then** la empresa queda marcada con error, se puede reintentar y no queda activa.

---

### User Story 3 - Reconocer la empresa por su subdominio (Priority: P2)

Quien entra a la dirección de un complejo ve la página con su nombre y sus colores. Si el complejo está suspendido o no existe, ve un aviso claro.

**Why this priority**: Es la base del aislamiento entre empresas, y todos los módulos siguientes dependen de ella.

**Independent Test**: Abrir el subdominio de dos empresas, uno suspendido y uno inexistente.

**Acceptance Scenarios**:

1. **Given** una empresa activa, **When** se abre su subdominio, **Then** se ve su nombre y sus colores.
2. **Given** una empresa suspendida, **When** se abre su subdominio, **Then** se ve un aviso de servicio suspendido.
3. **Given** un subdominio sin empresa, **When** se abre, **Then** se ve una página "complejo no encontrado" con enlace al inicio.
4. **Given** dos empresas, **When** se consulta una, **Then** nunca aparecen datos de la otra.

---

### User Story 4 - Administrar las empresas (Priority: P2)

El Admin Global ve todas las empresas, las busca, corrige sus datos y las suspende o reactiva.

**Why this priority**: Es la operación diaria de la plataforma, pero depende de que ya existan empresas.

**Independent Test**: Editar una empresa, suspenderla y reactivarla, comprobando el subdominio en cada paso.

**Acceptance Scenarios**:

1. **Given** varias empresas, **When** abre la lista, **Then** ve nombre, subdominio, plan, estado y fecha de alta.
2. **Given** la lista, **When** busca por nombre, RUC o subdominio, **Then** ve solo las coincidencias.
3. **Given** una empresa, **When** edita su nombre o colores, **Then** el cambio se ve en su página.
4. **Given** una empresa activa, **When** la suspende y confirma, **Then** el subdominio muestra el aviso y sus datos se conservan.
5. **Given** una empresa suspendida, **When** la reactiva, **Then** su página vuelve a funcionar.
6. **Given** cualquier alta, edición, suspensión o reactivación, **When** termina, **Then** queda en la auditoría global.

### Edge Cases

- Dos altas simultáneas con el mismo subdominio: solo una se guarda y la otra recibe el aviso de subdominio usado.
- Reintentar un alta fallida no duplica la base ni la empresa.
- El subdominio no se puede cambiar después del alta, porque define la dirección y el nombre de la base.
- Un color de marca con poco contraste se rechaza con un mensaje claro, para no romper la accesibilidad.
- Si la base de control no responde, el subdominio muestra un aviso temporal y no "complejo no encontrado".
- Una sesión vencida se envía de nuevo al ingreso, sin perder la pantalla de destino.

## Requirements *(mandatory)*

### Functional Requirements

**Acceso del Admin Global**

- **FR-001**: El sistema MUST permitir que el Admin Global ingrese con correo y contraseña en su dirección exclusiva.
- **FR-002**: El sistema MUST guardar las contraseñas solo como hash, según RNF-SEG-02.
- **FR-003**: Las sesiones MUST cumplir RNF-SEG-03, y el sistema MUST permitir cerrar sesión.
- **FR-004**: El sistema MUST bloquear el ingreso por 15 minutos tras 5 intentos fallidos (RNF-SEG-04).
- **FR-005**: Toda acción de administración MUST validar la sesión y el rol en el back.
- **FR-006**: El primer Admin Global MUST crearse con un comando de instalación, sin registro público.

**Alta y gestión de empresas**

- **FR-007**: El sistema MUST crear empresas con nombre, RUC, subdominio, plan y colores opcionales.
- **FR-008**: El sistema MUST validar el subdominio según RF-AG-02 y el RUC con 11 dígitos, sin duplicados.
- **FR-009**: El alta MUST crear y migrar la base propia de la empresa en 2 minutos o menos.
- **FR-010**: Un alta fallida MUST quedar visible y poder reintentarse sin duplicar nada.
- **FR-011**: El sistema MUST listar y buscar empresas por nombre, RUC o subdominio.
- **FR-012**: El sistema MUST editar nombre, RUC, plan y colores, y MUST impedir cambiar el subdominio.
- **FR-013**: El sistema MUST suspender y reactivar empresas, con confirmación y sin borrar datos.
- **FR-014**: Cada cambio MUST registrarse en una auditoría de solo inserción (RNF-SEG-10).
- **FR-015**: El sistema MUST incluir un comando único e idempotente que aplique migraciones a todas las bases y registre su versión (RNF-MT-03).

**Reconocimiento por subdominio**

- **FR-016**: El back MUST identificar la empresa solo por el subdominio de la petición.
- **FR-017**: El sistema MUST mostrar la página básica de una empresa activa con su nombre y colores.
- **FR-018**: El sistema MUST mostrar avisos propios para empresa suspendida, inexistente y fallo temporal.
- **FR-019**: Las pruebas MUST demostrar que una empresa no accede a datos de otra (RNF-MT-02).

**Interfaz**

- **FR-020**: Las pantallas MUST usar la plantilla y los componentes de la funcionalidad 001, con el menú del Admin Global.
- **FR-021**: Las opciones del menú sin pantalla todavía MUST mostrarse como "Próximamente" y no llevar a un error.

### Key Entities

- **Usuario**: cuenta con correo, hash de contraseña y marca de Admin Global.
- **Empresa**: nombre, RUC, subdominio, estado (preparando, activa, suspendida o con error), plan, nombre de su base y colores.
- **Plan**: nombre y límites. Se cargan planes iniciales; su gestión queda para RF-AG-08.
- **Versión de migración**: qué versión tiene cada base de empresa.
- **Auditoría global**: quién hizo qué, antes y después, desde qué IP y cuándo.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Una empresa nueva queda lista y visible en su dirección en 2 minutos o menos.
- **SC-002**: El Admin Global completa el formulario de alta en menos de 1 minuto.
- **SC-003**: Las pruebas de aislamiento registran 0 accesos cruzados entre empresas.
- **SC-004**: Ninguna acción de administración funciona sin sesión válida en la prueba de cada ruta.
- **SC-005**: Una suspensión se refleja en el subdominio en 60 segundos o menos.
- **SC-006**: Repetir el comando de migraciones no cambia nada ni produce errores.
- **SC-007**: Todas las pantallas nuevas pasan la revisión de accesibilidad, en computadora y celular.

## Assumptions

- En local se usan direcciones como `admin.localhost:3000` y `canchaslima.localhost:3000`, porque el dominio se compra en el despliegue.
- La protección adicional de Cloudflare Access se configura en el despliegue. El ingreso propio funciona desde ahora.
- El RUC se escribe a mano; el autocompletado (RF-EXT-02) se agrega con los servicios externos.
- El logo se sube cuando exista el almacenamiento de archivos. Mientras tanto se muestran las iniciales de la empresa.
- La invitación al Admin de empresa, el personal y los demás roles llegan en la funcionalidad 003.
- Las bases de empresa se crean en el mismo proyecto de Neon, con el rol propietario. Esto debe confirmarse al inicio del plan (`arquitectura.md`, sección 12).
- Turnstile se agrega en el despliegue, porque necesita el dominio.
