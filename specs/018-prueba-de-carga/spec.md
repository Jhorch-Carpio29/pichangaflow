# Feature Specification: Prueba de carga en vivo

**Feature Branch**: `018-prueba-de-carga`
**Created**: 2026-12-13
**Status**: Draft
**Input**: "Demostrar en vivo la prueba de carga: muchos clientes reservando a la vez, máximo 150 usuarios (decisión del equipo para gastar poco de la cuota gratis), con los planes gratuitos y sin pasar el límite diario."

**Requisitos que cubre**: RNF-REN (tiempos con carga), RNF-ESC (escala), RNF-CON (nunca dos reservas del mismo turno). Rúbrica: 13 (pruebas de carga y rendimiento).

**Fuera de alcance**: más de 150 usuarios y planes de pago (019). La mejora de conexiones (pooler de Neon) se hace después de la primera medición, para comparar antes y después.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Muchos clientes reservan a la vez (Priority: P1)

Hasta 150 clientes de prueba miran la disponibilidad y separan el primer turno libre al mismo tiempo, en un complejo de prueba. Gana uno por turno; los demás reciben "turno ocupado" y prueban otro.

**Independent Test**: al terminar, el complejo de prueba no tiene dos reservas activas que se crucen y no hubo errores del servidor por encima del 10 %.

**Acceptance Scenarios**:

1. **Given** 150 clientes pidiendo el mismo turno, **When** separan a la vez, **Then** solo uno lo consigue y el resto recibe 409.
2. **Given** la prueba en marcha, **When** los errores del servidor pasan del 10 %, **Then** k6 se detiene solo.
3. **Given** la prueba completa, **When** se cuentan las peticiones, **Then** no pasan de unas 20 000 (el plan gratis da 100 000 al día).

---

### User Story 2 - Verlo en vivo (Priority: P1)

Durante la prueba se ven a la vez: el panel web de k6 (usuarios, peticiones por segundo, tiempos y errores), el mapa de turnos del admin llenándose solo, y los paneles de Cloudflare, Upstash y Neon. Al final queda un informe HTML.

**Independent Test**: el panel de k6 abre en `http://localhost:5665` y el informe queda en `tests/pruebas-de-carga/resultados/`.

---

### User Story 3 - Todo se prepara y se limpia sin tocar datos reales (Priority: P1)

Un script crea los clientes de prueba con sesión lista (sin contraseña, porque el ingreso exige Turnstile) solo en un complejo cuyo subdominio empiece con `carga`, y otro los borra junto con sus reservas.

**Independent Test**: después de limpiar no queda ningún usuario `@carga.pichangaflow.test` ni reservas suyas.

### Edge Cases

- Separar no envía correos (cancelar sí): por eso la prueba solo separa; las separaciones vencen solas a los minutos.
- Un cliente puede tener 2 separaciones a la vez: si ya tiene 2, recibe 422 y se cuenta aparte.
- El límite por IP de Cloudflare bloquearía a k6 (todo sale de una IP): se apaga durante la prueba y se vuelve a prender.
- Los tokens de las sesiones de prueba quedan en un archivo local ignorado por git y vencen en 1 día.

## Requirements *(mandatory)*

- **FR-001**: `npm run carga -- preparar carga 150` crea 150 clientes de prueba con sesión en el complejo `carga`; se niega con otro subdominio.
- **FR-002**: `npm run carga -- limpiar carga` borra esos clientes, sus sesiones y sus reservas.
- **FR-003**: `tests/pruebas-de-carga/reservas.js` sube de 25 a 150 usuarios en 6 minutos y mide reservas logradas, choques, límites y errores.
- **FR-004**: La guía `tests/pruebas-de-carga/README.md` explica paso a paso cómo prepararla, correrla, mirarla en vivo y limpiar.

## Success Criteria *(mandatory)*

- **SC-001**: Cero reservas activas que se crucen al terminar.
- **SC-002**: Se identifica con datos en qué número de usuarios empiezan los errores o la lentitud.
- **SC-003**: La prueba no deja al sitio sin cuota diaria.
