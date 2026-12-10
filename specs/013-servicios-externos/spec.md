# Feature Specification: Servicios externos

**Feature Branch**: `013-servicios-externos`
**Created**: 2026-12-09
**Status**: Draft
**Input**: "Continúa con lo que sigue en orden": módulo M14, servicios externos. Autocompletar el nombre con el DNI y la razón social con el RUC, y mostrar el clima del turno en canchas al aire libre.

**Requisitos que cubre**: RF-EXT-01, RF-EXT-02, RF-EXT-04, RF-RES-08, RNF-REN-06, RNF-DIS-04, RNF-PRI-02 y RNF-PRI-04 para lo nuevo. RF-EXT-03 (feriados) ya está hecho en la 005 y RF-EXT-05 (mapa con "Cómo llegar") en la página pública de la 005.

**Fuera de alcance**: boletas y facturas electrónicas ante SUNAT (RF-EXT-06, futuro), pago con tarjeta (RF-PAG-05) y el portal de complejos (RF-RES-01).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Autocompletar el nombre con el DNI (Priority: P1)

Quien escribe un DNI de 8 dígitos ve el nombre completo puesto solo: el cajero al registrar un cliente en mostrador o al emitir un comprobante con DNI, el Admin de empresa al invitar a su personal y el cliente en su perfil. Si el nombre no llega en 2 segundos, se escribe a mano y nada se detiene.

**Why this priority**: Es "Debe" y se usa todos los días en caja: ahorra tiempo y errores de tipeo.

**Independent Test**: En mostrador, buscar un DNI que no es cliente; al abrir "Registrar cliente" el nombre ya aparece escrito.

**Acceptance Scenarios**:

1. **Given** un DNI válido, **When** se terminan de escribir sus 8 dígitos, **Then** el campo nombre se llena con el nombre completo (si estaba vacío) y se avisa "Nombre encontrado".
2. **Given** que ninguna de las 3 APIs responde o no conoce el DNI, **When** se escribe, **Then** se avisa "No lo encontramos: escríbelo a mano" y el formulario se guarda igual.
3. **Given** el mismo DNI consultado hace poco, **When** se vuelve a consultar, **Then** la respuesta sale de la caché, sin gastar cuota de las APIs.
4. **Given** un cliente que ya hizo 5 consultas hoy (o el personal 100), **When** intenta otra, **Then** se le pide escribir a mano: nadie puede recorrer DNIs para sacar nombres.

---

### User Story 2 - Autocompletar la razón social con el RUC (Priority: P1)

El Admin Global, al crear una empresa, y el cajero, al emitir un comprobante con RUC, escriben los 11 dígitos y ven la razón social puesta sola, con el estado del contribuyente (por ejemplo "ACTIVO · HABIDO").

**Why this priority**: Es "Debe" y evita razones sociales mal escritas en comprobantes y empresas.

**Independent Test**: Crear una empresa escribiendo solo el RUC y ver la razón social llenada.

**Acceptance Scenarios**:

1. **Given** un RUC con dígito verificador correcto, **When** se escribe, **Then** se llena la razón social y se muestra el estado y la condición.
2. **Given** un RUC con dígito verificador incorrecto, **When** se escribe, **Then** se avisa al instante que el RUC no es válido, sin consultar fuera.
3. **Given** un contribuyente "BAJA" o "NO HABIDO", **When** se consulta, **Then** se llena igual y se avisa en ámbar.

---

### User Story 3 - Clima del turno en canchas al aire libre (Priority: P2)

El cliente que elige un turno en una cancha no techada ve el pronóstico de esa hora: temperatura, probabilidad de lluvia y el estado del cielo. En canchas techadas no se muestra.

**Why this priority**: Es "Debería": ayuda a decidir, pero la reserva funciona sin él.

**Independent Test**: Elegir mañana a las 20:00 en una cancha al aire libre y ver "20:00 · 18 °C · lluvia 60 %" en la barra de separar.

**Acceptance Scenarios**:

1. **Given** una cancha al aire libre y una fecha dentro de los próximos 16 días, **When** el cliente elige un turno, **Then** ve el clima de la hora de inicio.
2. **Given** una cancha techada, un complejo sin ubicación en el mapa o una fecha más lejana, **When** elige un turno, **Then** no se muestra clima ni se consulta.
3. **Given** que el servicio de clima no responde, **When** elige un turno, **Then** la barra se ve igual, sin clima y sin errores.
4. **Given** muchos clientes viendo el mismo día, **When** eligen turnos, **Then** el pronóstico sale de la caché (1 hora por complejo y día).

### Edge Cases

- DNI con letras o menos dígitos: no se consulta.
- Nombre ya escrito a mano: el autocompletado no lo pisa.
- APIs sin claves configuradas (en local o antes de crear las cuentas): todo se escribe a mano, sin errores.
- Una API lenta no bloquea a la siguiente: el tiempo total nunca pasa de 2 s.
- El DNI completo no aparece en los logs (RNF-PRI-04).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El sistema DEBE consultar el DNI en hasta 3 servicios en cadena (Decolecta, apiperu.dev y Factiliza), saltando los que no tienen clave, y devolver nombres, apellidos y nombre completo.
- **FR-002**: El sistema DEBE consultar el RUC con la misma cadena y devolver razón social, dirección, estado y condición.
- **FR-003**: La cadena DEBE terminar en 2 segundos como máximo; si no hay respuesta, responde "no encontrado" y el usuario escribe a mano.
- **FR-004**: El sistema DEBE validar el RUC con su dígito verificador antes de consultar.
- **FR-005**: El sistema DEBE guardar en caché cada DNI por 1 día y cada RUC por 30 días.
- **FR-006**: Consultar DNI exige sesión; el cliente puede hacer 5 consultas al día y el personal y el Admin Global 100. Consultar RUC es solo para el Admin Global, el Admin de empresa y el cajero.
- **FR-007**: El formulario llena el nombre o la razón social solo si el campo está vacío.
- **FR-008**: El sistema DEBE mostrar el clima por hora del turno elegido en canchas al aire libre, para fechas de hoy a 15 días después, si el complejo tiene ubicación.
- **FR-009**: El pronóstico se guarda en caché 1 hora por complejo y día.
- **FR-010**: Ninguna falla de un servicio externo detiene un formulario ni la reserva (RNF-DIS-04).
- **FR-011**: Al registrar personal, el Admin de empresa consulta primero Factiliza y el formulario se llena con nombre, dirección, distrito, provincia, departamento, fecha de nacimiento y sexo; todo opcional salvo el nombre, y se guarda como ficha del trabajador en ese complejo. A los clientes solo se les piden nombres y apellidos.
- **FR-012**: Se muestra de qué API vino el dato ("encontrado en Factiliza"). Con otro DNI, los campos llenados por la consulta anterior se actualizan; lo escrito a mano nunca se pisa.

### Key Entities

- **Persona consultada**: número de DNI, nombres, apellido paterno, apellido materno y nombre completo. No se guarda en la base: solo en la caché de 1 día.
- **Contribuyente consultado**: RUC, razón social, dirección, estado y condición.
- **Clima por hora**: hora, temperatura, probabilidad de lluvia y código del estado del cielo.

## Success Criteria *(mandatory)*

- **SC-001**: El nombre o la razón social aparece en menos de 2 s, o se pide escribirlo a mano.
- **SC-002**: Un DNI o RUC repetido responde desde la caché sin consultar fuera.
- **SC-003**: Con los 3 servicios caídos, registrar un cliente o emitir un comprobante sigue funcionando.
- **SC-004**: El clima aparece al elegir un turno al aire libre y nunca en canchas techadas.

## Assumptions

- Las claves de las APIs las crea el usuario y se guardan como secretos del Worker (`DECOLECTA_TOKEN`, `APIPERU_TOKEN`, `FACTILIZA_TOKEN`). Sin ellas todo se escribe a mano.
- Open-Meteo no pide clave; su plan gratis es para uso no comercial, válido para el proyecto del curso.
- La caché usa Workers KV, el mismo espacio de la página pública. El límite de consultas usa Upstash Redis; sin Redis (en local) no hay límite.
- Los nombres llegan en mayúsculas y se muestran con mayúscula inicial ("Juan Pérez Quispe").
