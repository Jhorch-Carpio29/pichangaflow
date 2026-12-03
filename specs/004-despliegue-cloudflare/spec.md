# Feature Specification: Despliegue en Cloudflare

**Feature Branch**: `004-despliegue-cloudflare`

**Created**: 2026-12-01

**Status**: Draft

**Input**: User description: "Funcionalidad 004: publicar PichangaFlow en internet con el dominio pichangaflow.online, cada complejo en su subdominio, correos reales y despliegue automático."

**Requisitos que cubre**: RF-ACC-01 (Turnstile), RF-ACC-06 (Cloudflare Access), RNF-SEG-01, RNF-SEG-05, RNF-SEG-08, RNF-DIS-01, RNF-REN-03, RNF-OBS-03, RNF-COS-01. Rúbrica: criterios 8, 10, 12 y 14.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - PichangaFlow está en internet (Priority: P1)

Cualquier persona abre `pichangaflow.online` desde su celular y ve la portada. Cada complejo funciona en su propio subdominio, por ejemplo `canchaslima.pichangaflow.online`, y el Admin Global entra por `admin.pichangaflow.online`.

**Why this priority**: Sin publicar, el producto no se puede usar ni mostrar en la demo.

**Independent Test**: Abrir las tres direcciones desde un celular con datos móviles.

**Acceptance Scenarios**:

1. **Given** el sitio publicado, **When** se abre el dominio, **Then** carga la portada con candado de seguridad.
2. **Given** una empresa activa, **When** se abre su subdominio, **Then** se ve su página sin configurar nada nuevo en el DNS.
3. **Given** una dirección con `http://`, **When** se abre, **Then** pasa sola a `https://`.
4. **Given** la base de datos, **When** se consulta `/api/salud`, **Then** responde sano desde internet.

---

### User Story 2 - Los correos llegan de verdad (Priority: P1)

Las invitaciones, confirmaciones y recuperaciones llegan a la bandeja de cada persona, enviadas desde una dirección de `pichangaflow.online`.

**Why this priority**: Sin correo real nadie puede activar su cuenta.

**Independent Test**: Invitar a un cajero con un correo real y aceptar la invitación desde ese correo.

**Acceptance Scenarios**:

1. **Given** una invitación, **When** se envía, **Then** llega a la bandeja de entrada en menos de 1 minuto.
2. **Given** el correo, **When** se revisa, **Then** el remitente es de `pichangaflow.online` y el enlace apunta al subdominio correcto.
3. **Given** que el servicio de correo falla, **When** se invita a alguien, **Then** el admin ve un aviso claro y puede reenviar después.

---

### User Story 3 - Cada cambio se publica solo (Priority: P2)

Cuando un pull request se une a `main` y sus pruebas pasan, el sistema se publica solo y aplica las migraciones pendientes.

**Why this priority**: Evita errores manuales y cubre el criterio de CI/CD.

**Independent Test**: Unir un cambio pequeño y verlo publicado sin hacer nada más.

**Acceptance Scenarios**:

1. **Given** un pull request aprobado, **When** se une a `main`, **Then** se publica en menos de 15 minutos.
2. **Given** pruebas que fallan, **When** se intenta unir, **Then** no se publica nada.
3. **Given** una migración nueva, **When** se publica, **Then** se aplica en todas las bases antes de servir el código nuevo.

---

### User Story 4 - Protección del sitio (Priority: P2)

El sitio frena bots y abusos. El panel global tiene una segunda puerta de seguridad y los formularios públicos tienen verificación anti-bots.

**Why this priority**: Un SaaS público recibe ataques desde el primer día.

**Independent Test**: Superar el límite de peticiones y comprobar el bloqueo; abrir el panel global sin autorización.

**Acceptance Scenarios**:

1. **Given** más de 100 peticiones por minuto desde una IP a la API, **When** siguen llegando, **Then** se bloquean.
2. **Given** una persona no autorizada, **When** abre el panel global, **Then** Cloudflare le pide verificar su identidad antes de ver la página.
3. **Given** el registro, el ingreso o la recuperación, **When** se envían, **Then** pasan una verificación anti-bots invisible para personas.

### Edge Cases

- Un subdominio inexistente muestra "Complejo no encontrado", no un error del proveedor.
- Una publicación fallida deja en línea la versión anterior.
- Las claves nunca quedan en el repositorio ni en los registros de GitHub Actions.
- Una cuenta de correo nueva empieza con pocos envíos diarios: el sistema avisa si se supera el límite.

## Requirements *(mandatory)*

### Functional Requirements

**Publicación**

- **FR-001**: El front y el back MUST publicarse como servicios separados en el dominio, con `/api` dirigido al back en todas las direcciones.
- **FR-002**: El dominio y todos sus subdominios MUST usar HTTPS obligatorio y HSTS (RNF-SEG-01).
- **FR-003**: Las empresas nuevas MUST funcionar en su subdominio sin pasos manuales.
- **FR-004**: El back MUST conectarse a la base de control y a la base de cada empresa desde internet, con conexiones reutilizadas.
- **FR-005**: La dirección principal sin subdominio MUST mostrar la portada.

**Correo**

- **FR-006**: Los correos MUST enviarse desde una dirección de `pichangaflow.online` con autenticación de dominio, para no caer en spam.
- **FR-007**: En local, los correos MUST seguir mostrándose en la consola.
- **FR-008**: Los correos MUST tener una versión con diseño de la marca y una de solo texto.

**Despliegue automático**

- **FR-009**: Unir a `main` MUST ejecutar pruebas, migraciones y publicación, en ese orden.
- **FR-010**: Las claves MUST guardarse solo como secretos de Cloudflare y de GitHub (RNF-SEG-08).

**Protección**

- **FR-011**: La API MUST limitar a 100 peticiones por minuto por IP y activar la protección contra bots (RNF-SEG-05).
- **FR-012**: El panel global MUST protegerse además con Cloudflare Access (RF-ACC-06).
- **FR-013**: Registro, ingreso y recuperación MUST pasar Turnstile en producción.

**Operación**

- **FR-014**: Un servicio externo MUST revisar `/api/salud` cada 5 minutos y avisar por correo si falla (RNF-DIS-01).
- **FR-015**: El sitio MUST medir visitas y Core Web Vitals sin cookies (RNF-REN-03).

### Key Entities

Esta funcionalidad no crea datos de negocio. Agrega configuración y secretos.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: La portada carga su contenido principal en 2.5 segundos o menos en un celular con 4G.
- **SC-002**: Un correo de invitación llega en menos de 1 minuto.
- **SC-003**: Un cambio unido a `main` queda publicado en menos de 15 minutos, sin pasos manuales.
- **SC-004**: El mes sin demo cuesta US$ 0, salvo el dominio (RNF-COS-01).
- **SC-005**: El sitio obtiene calificación A o superior en una prueba pública de configuración SSL.

## Assumptions

- El usuario compra `pichangaflow.online` en Namecheap y delega su DNS a Cloudflare (plan Free).
- El correo usa Resend, como indica `tecnologias.md`: es gratis para cualquier destinatario hasta ≈ 3,000 correos al mes. El correo de Cloudflare se descartó porque enviar a cualquier destinatario exige Workers de pago.
- Configurar Cloudflare, Neon, Resend y GitHub son tareas manuales del equipo. El sistema da los pasos y los comandos.
- El balanceador, la réplica y Workers de pago se activan solo en la demo, en una funcionalidad aparte.
- Redis y Sentry se configuran cuando un módulo los necesite.
