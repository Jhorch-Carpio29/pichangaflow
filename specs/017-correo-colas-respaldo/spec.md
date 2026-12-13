# Feature Specification: Correo, colas y respaldo

**Feature Branch**: `017-correo-colas-respaldo`
**Created**: 2026-12-10
**Status**: Draft
**Input**: "Configurar bien la parte de correo, colas y respaldo antes de la prueba de carga."

**Requisitos que cubre**: arquitectura §1 paso 6 ("lo lento va a una cola"), §7 (respaldo diario en R2); RNF-DIS (recuperación ante fallos) y RNF-REN (el usuario no espera al correo). Rúbrica: 12 (mensajería asíncrona) y 15 (respaldo y recuperación).

**Ya hecho antes**: correos con Resend y plantilla con la marca del complejo (logo, color y nombre); avisos de la campana en la base de cada empresa.

**Fuera de alcance**: prueba de carga (018); Load Balancer, réplica y Access (019, de pago). Los avisos de la campana no pasan por la cola: son una escritura rápida en la base.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - El usuario no espera al correo (Priority: P1)

Al registrarse, pedir un enlace, aprobar un evento o recibir un comprobante, el sistema deja el correo en una cola y responde al instante. Un proceso aparte lo envía con Resend y, si Resend falla, lo reintenta solo.

**Independent Test**: con Resend caído, el registro responde bien y el correo sale cuando Resend vuelve.

**Acceptance Scenarios**:

1. **Given** un registro, **When** se envía el formulario, **Then** responde sin esperar a Resend y el correo llega en segundos.
2. **Given** que Resend falla, **When** la cola intenta enviar, **Then** lo reintenta hasta 5 veces, con un minuto entre intentos.
3. **Given** el entorno local o las pruebas, **When** no hay cola, **Then** el correo se envía directo (o en consola), como antes.

---

### User Story 2 - Copia diaria de todas las bases (Priority: P1)

Cada madrugada se guarda una copia de la base de control y de la base de cada empresa en un bucket privado de R2. Las copias duran 30 días.

**Independent Test**: lanzar el respaldo a mano en GitHub Actions y ver en R2 la carpeta del día con un archivo por base.

**Acceptance Scenarios**:

1. **Given** las 03:00 de Lima, **When** corre el respaldo, **Then** en `pichangaflow-respaldos/AAAA-MM-DD/` hay un archivo por base.
2. **Given** una copia con más de 30 días, **When** pasa la regla del bucket, **Then** se borra sola.

---

### User Story 3 - La copia se puede restaurar (Priority: P1)

Una copia que no se probó no sirve. Cada respaldo se restaura en una base de prueba vacía (`pfprueba_…`, dentro de GitHub, sin tocar Neon) y se comprueba que tenga las mismas tablas y filas.

**Independent Test**: el job falla si alguna copia no se restaura igual que el original.

**Acceptance Scenarios**:

1. **Given** la copia de una base, **When** se restaura, **Then** tiene el mismo número de tablas y de filas en su tabla principal.
2. **Given** una copia dañada, **When** se restaura, **Then** el job falla y GitHub avisa por correo.

---

### User Story 4 - Los correos no caen en spam (Priority: P2)

El dominio queda con SPF, DKIM y DMARC, y se comprueba con un correo real.

**Independent Test**: un correo de "recuperar contraseña" llega a la bandeja principal de Gmail con SPF, DKIM y DMARC en PASS.

### Edge Cases

- Un mensaje que falla 5 veces se descarta y queda en el registro del Worker.
- Si una base de empresa no responde al respaldar, el job falla (no se guarda un respaldo a medias sin avisar).
- El respaldo nunca escribe en Neon: solo lee.

## Requirements *(mandatory)*

- **FR-001**: En producción, todo correo pasa por la cola `pichangaflow-correos`; el consumidor lo envía con Resend y reintenta si falla.
- **FR-002**: Sin cola (local, pruebas), el correo se envía como antes.
- **FR-003**: Un workflow diario guarda en R2 una copia de la base de control y de cada empresa activa o suspendida.
- **FR-004**: Cada copia se restaura en una base `pfprueba_` de un Postgres temporal y se compara con el original.
- **FR-005**: `infra/README.md` explica cómo crear la cola, el bucket, la regla de 30 días y DMARC, y cómo restaurar una copia a mano.

## Success Criteria *(mandatory)*

- **SC-001**: Las acciones que envían correo responden sin esperar a Resend.
- **SC-002**: Hay una copia restaurable de cada base, de cada uno de los últimos 30 días.
- **SC-003**: Un correo real llega a la bandeja principal con SPF, DKIM y DMARC en PASS.
