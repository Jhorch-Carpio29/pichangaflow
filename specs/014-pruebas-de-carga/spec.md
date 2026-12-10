# Feature Specification: Pruebas de carga

**Feature Branch**: `014-pruebas-de-carga`
**Created**: 2026-12-09
**Status**: Draft
**Input**: "Continúa con lo que sigue en orden": los 14 módulos están hechos; falta el criterio 13 de la rúbrica, pruebas de carga con k6.

**Requisitos que cubre**: RNF-CAR-01, RNF-CAR-02, RNF-CAR-03, RNF-REN-01 y RNF-REN-02. RNF-CAR-05 (caché) se revisa en el panel de Cloudflare durante la corrida; RNF-CAR-06 y 07 ya tienen pruebas de integración.

**Fuera de alcance**: la infraestructura de pago para la demo (Workers Paid, réplica de Neon, Load Balancer). Las pruebas quedan listas para correr cuando se contrate; hoy se corren en local y con carga pequeña.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Nadie reserva el mismo turno dos veces (Priority: P1)

Muchos clientes piden el mismo turno en el mismo instante. Solo uno lo obtiene; los demás reciben "ocupado".

**Why this priority**: Es la regla más importante del negocio y la que más se rompe con carga.

**Independent Test**: Correr el escenario "misma hora" con 100 clientes.

**Acceptance Scenarios**:

1. **Given** 100 clientes con sesión y un turno libre, **When** los 100 lo separan a la vez, **Then** hay exactamente 1 respuesta 201 y 99 respuestas 409.
2. **Given** que la prueba terminó, **When** se limpia, **Then** las separaciones creadas se cancelan y el turno vuelve a estar libre.

---

### User Story 2 - El sistema aguanta la mezcla real de uso (Priority: P1)

Muchos usuarios miran el complejo y la disponibilidad y algunos separan y cancelan turnos, todo a la vez.

**Why this priority**: Es la meta de la rúbrica (2,000 usuarios activos) y de RNF-CAR-01.

**Independent Test**: Correr el escenario "mezcla" con el perfil "humo" en local.

**Acceptance Scenarios**:

1. **Given** el perfil elegido (humo, carga o sostenida), **When** corre la mezcla, **Then** los errores son < 1 %, las lecturas tienen p95 ≤ 300 ms y las escrituras p95 ≤ 800 ms; si no, k6 termina con falla.
2. **Given** un turno que otro usuario tomó antes, **When** se intenta separar, **Then** el 409 se cuenta como respuesta esperada, no como error.

---

### Edge Cases

- El complejo no vende en línea (sin Yape ni Plin activos): la prueba se detiene en la preparación con un mensaje claro.
- No hay turnos libres el día elegido: se avisa y no se mide nada.
- Las cuentas de prueba ya existen: prepararlas otra vez no cambia nada.

## Requirements *(mandatory)*

- **FR-001**: Un comando crea el complejo de prueba `carga` (base `pfprueba_carga`, 2 canchas, horario, tarifas y Yape) y las cuentas de cliente de prueba (`carga-NNN@pfprueba.pe`), con contraseña tomada del entorno y nunca escrita en el repositorio.
- **FR-002**: Escenario "misma hora" con umbrales que fallan si no hay exactamente 1 reserva creada.
- **FR-003**: Escenario "mezcla" con 3 perfiles: humo (20 usuarios, 1 min), carga (2,000 usuarios, 15 min) y sostenida (500 usuarios, 1 h).
- **FR-004**: Umbrales de k6 con las metas de RNF-REN-01 y 02 y errores < 1 %.
- **FR-005**: Se corren con la imagen oficial de k6 en Docker, contra local o contra la dirección que se indique.

## Success Criteria *(mandatory)*

- **SC-001**: "misma hora" con 100 clientes termina con 1 reserva y 99 rechazos, sin duplicados.
- **SC-002**: "mezcla" en perfil humo pasa todos los umbrales en local.
- **SC-003**: Los comandos y resultados quedan en `tests/pruebas-de-carga/README.md` para el informe.

## Assumptions

- En local no se pide Turnstile; contra producción se usa la dirección de staging de la demo (pendiente, con pago).
- Las cuentas de prueba viven en la base de control de desarrollo, nunca en producción.
