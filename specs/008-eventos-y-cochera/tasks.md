# Tasks: Eventos y cochera

**Tests**: Obligatorios por el principio IV de la constitución.

## Phase 1: Setup

- [X] T001 Actualizar `.specify/memory/base-de-datos.md`: tarifa por día, pago de evento, código de entrada guardado (no hash), devolución de evento, estadía con turno y los tipos de movimiento `evento` y `cochera`

## Phase 2: Base común (bloquea todas las historias)

- [X] T002 Crear la migración 5 de empresa (cambios a `cancha`, `politica`, `reserva`, `devolucion`, `movimiento_caja` y `comprobante`; `evento`, `evento_cancha`, `pago_evento`, `tipo_entrada`, `entrada`, `registro_ingreso`, `cochera`, `estadia_cochera`; RLS, permisos de `pf_empresa`, índices únicos parciales y triggers de solo inserción) en `db/migrations/tenant/index.ts` y su esquema Drizzle en `apps/api/src/infrastructure/base-de-datos/esquema-empresa.ts`
- [X] T003 [P] Crear los esquemas zod compartidos de evento, solicitud, pago, entradas y puerta en `packages/shared/src/eventos/`, y de cochera y estadía en `packages/shared/src/cochera/`; sumar los avisos `eventos`, `aforo` y `cochera` a `esquemaAvisoEnVivo` en `packages/shared/src/reservas/index.ts`
- [X] T004 [P] Crear el dominio de eventos (total, adelanto, vencimiento, devolución, transiciones de estado, días válidos, aforo) en `apps/api/src/domain/eventos/` y de cochera (placa normalizada, monto) en `apps/api/src/domain/cochera/`
- [X] T005 [P] Pruebas del dominio de eventos y cochera en `tests/pruebas-unitarias/api/reglas-eventos.test.ts`
- [X] T006 Crear los puertos `RepositorioEventos` y `RepositorioCochera` en `apps/api/src/application/puertos/eventos.ts` y `cochera.ts` y sumarlos a `apps/api/src/application/dependencias.ts` (`RepositorioCochera` se crea con US6)
- [X] T007 Crear los repositorios en `apps/api/src/infrastructure/base-de-datos/repositorio-eventos.ts` y `repositorio-cochera.ts`, conectarlos en `apps/api/src/infrastructure/abrir-dependencias.ts` y sus dobles en `tests/pruebas-unitarias/api/dobles-eventos.ts` (`repositorio-cochera.ts` se crea con US6)
- [X] T008 Pruebas de integración de la migración 5 y la RLS de las tablas nuevas en `tests/pruebas-de-integracion/eventos-y-cochera.test.ts`

## Phase 3: User Story 1 - Solicitar o registrar un evento con su total (P1) 🎯 MVP

**Prueba independiente**: cancha 1 a S/ 400 por día, campeonato de 2 días, total S/ 800 y solicitud en el panel; otro registrado desde el panel nace aprobado.

- [X] T009 [P] [US1] Pruebas de tarifas por día, solicitud (días pasados, espacio sin tarifa, aforo solo en conciertos, total), registro desde el panel (nace aprobado, choques) y ajuste del total con motivo en `tests/pruebas-unitarias/api/eventos.test.ts`
- [X] T010 [US1] Crear los casos de uso de tarifas, solicitar, registrar, listar, detalle y ajustar total con auditoría y aviso `eventos` en `apps/api/src/application/casos-de-uso/eventos/solicitudes.ts`
- [X] T011 [US1] Crear las rutas de tarifas y eventos (`/api/publico/eventos/tarifas`, `/api/canchas/:id/tarifa-dia`, `/api/eventos/tarifa-complejo`, `POST /api/eventos/solicitudes`, `POST/GET /api/eventos`, `GET /api/eventos/:id`, `PUT /api/eventos/:id/total`) en `apps/api/src/interface/http/rutas/eventos.ts` y registrarlas en `apps/api/src/interface/http/app.ts`
- [X] T012 [US1] Sumar la tarifa por día a "Horarios y tarifas" y la del complejo a "Políticas"; crear "Solicitar evento" (con vuelta tras ingresar) en `apps/web/src/modulos/eventos/` y su página `cuenta/eventos/solicitar`; crear "Calendario de eventos" y "Solicitudes" con registro desde el panel en `panel/eventos` y `panel/eventos/solicitudes` (la tarifa del complejo quedó junto a las de las canchas, en "Horarios y tarifas")

## Phase 4: User Story 2 - Aprobar con choques a la vista y días en morado (P1)

**Prueba independiente**: con una reserva pagada el sábado no deja aprobar; cancelarla, aprobar y ver el sábado morado sin recargar.

- [X] T013 [P] [US2] Pruebas de choques (reservas, eventos, feriados y bloqueos), aprobar (reservas de origen evento, adelanto y plazo, correo), rechazar con motivo y disponibilidad con días de evento en `tests/pruebas-unitarias/api/eventos.test.ts`
- [X] T014 [US2] Crear aprobar y rechazar (una transacción que inserta las reservas de origen evento; `turno_ocupado` con el número de choques si algo choca) con correo, auditoría y avisos `eventos` y `disponibilidad` en `apps/api/src/application/casos-de-uso/eventos/aprobacion.ts`; marcar `estado: "evento"` en `GET /api/disponibilidad`
- [X] T015 [US2] Pruebas de integración de 10 aprobaciones simultáneas del mismo espacio y día (SC-002) en `tests/pruebas-de-integracion/eventos-y-cochera.test.ts`
- [X] T016 [US2] Crear el detalle del evento con sus choques y las acciones aprobar y rechazar en `panel/eventos/[id]`; pintar morado (sin reservar) los días de evento en el mapa y el calendario públicos y del personal en `apps/web/src/modulos/reservas/`

## Phase 5: User Story 3 - Adelanto, saldo, vencimiento, cancelación y "Mis eventos" (P1)

**Prueba independiente**: aprobar S/ 800, cobrar S/ 400 en Yape, verlo confirmado con saldo S/ 400; otro sin adelanto vence y libera.

- [X] T017 [P] [US3] Pruebas de pagos (sin turno, más que el saldo, idempotente, confirma con el adelanto, movimiento en el turno), vencimiento, fin, cancelación con devolución y "Mis eventos" en `tests/pruebas-unitarias/api/pagos-eventos.test.ts`
- [X] T018 [US3] Crear cobrar, cancelar y "Mis eventos" en `apps/api/src/application/casos-de-uso/eventos/pagos.ts`; vencer y finalizar en la tarea programada de `apps/api/src/application/casos-de-uso/reservas/` (la de cada minuto); comprobante con `pagoEventoId`; rutas `pagos`, `cancelar` y `/api/mis-eventos` (el vencimiento automático avisa en vivo pero aún no manda correo: la tarea programada no conoce la dirección web del complejo; el cajero ve "Eventos" en su menú para cobrar)
- [X] T019 [US3] Pruebas de integración de dos cobros simultáneos que pasarían el saldo y del vencimiento que libera los días en `tests/pruebas-de-integracion/eventos-y-cochera.test.ts`
- [X] T020 [US3] Sumar al detalle del evento el cobro (con `Cobro` y comprobante de la 007) y cancelar con devolución; crear "Mis eventos" en `cuenta/eventos`; la devolución de evento aparece en las pendientes del turno de caja

## Phase 6: User Story 4 - Entradas de concierto y aforo en vivo (P2)

**Prueba independiente**: concierto de aforo 300, 200 General y 50 VIP, descargar 250, anular una y ver 249 válidas.

- [ ] T021 [P] [US4] Pruebas de generar (solo conciertos confirmados, aforo, códigos únicos), listar, anular y aforo en `tests/pruebas-unitarias/api/entradas.test.ts`
- [ ] T022 [US4] Crear generar, listar, anular y aforo con auditoría y aviso `aforo` en `apps/api/src/application/casos-de-uso/eventos/entradas.ts` y sus rutas en `apps/api/src/interface/http/rutas/entradas.ts`
- [ ] T023 [US4] Crear "Entradas" en el detalle del concierto (tipos, generar, descarga CSV y página para imprimir con QR usando `qrcode` bajo demanda, anular, aforo en vivo) en `apps/web/src/modulos/eventos/entradas/`

## Phase 7: User Story 5 - El garitero en la puerta (P2)

**Prueba independiente**: escanear una válida ("Válida · VIP"), otra vez ("Ya usada"), y buscar por DNI una reserva de hoy.

- [ ] T024 [P] [US5] Pruebas de validar (válida, no existe, otro evento, otra fecha, usada con hora, anulada), concierto de hoy y búsqueda en la agenda en `tests/pruebas-unitarias/api/puerta.test.ts`
- [ ] T025 [US5] Crear `GET /api/puerta` y `POST /api/puerta/validar` (una sola operación; registro de ingreso; aviso `aforo`) en `apps/api/src/application/casos-de-uso/eventos/puerta.ts` y `rutas/entradas.ts`; sumar `?buscar=` a `GET /api/agenda`
- [ ] T026 [US5] Pruebas de integración de 20 validaciones simultáneas de la misma entrada (SC-003) en `tests/pruebas-de-integracion/eventos-y-cochera.test.ts`
- [ ] T027 [US5] Crear "Escáner de entradas" (cámara QR con el escáner de la 007, código digitado, resultado a pantalla completa, aforo) en `apps/web/src/modulos/puerta/` y su página `panel/escaner`; sumar a "Reservas de hoy" la búsqueda por DNI o nombre y ocultar acciones y montos al garitero

## Phase 8: User Story 6 - Cochera (P3)

**Prueba independiente**: 20 espacios, S/ 3 por hora, 2 horas gratis; ingresar ABC-123, ver 19 libres; salida a las 2 h 10 min sin reserva, cobrar S/ 9.

- [ ] T028 [P] [US6] Pruebas de configuración (no menos que ocupados), ingreso (llena, placa adentro, idempotente), salida (monto, horas gratis con reserva, sin turno, monto 0) y permisos del turno del garitero en `tests/pruebas-unitarias/api/cochera.test.ts`
- [ ] T029 [US6] Crear configurar, ingresar, calcular y registrar la salida con auditoría y aviso `cochera` en `apps/api/src/application/casos-de-uso/cochera/` y sus rutas en `apps/api/src/interface/http/rutas/cochera.ts`; abrir las rutas del turno de caja al garitero
- [ ] T030 [US6] Pruebas de integración de ingresos simultáneos con la cochera casi llena en `tests/pruebas-de-integracion/eventos-y-cochera.test.ts`
- [ ] T031 [US6] Crear "Cochera" (configuración para el admin; libres, ingreso, vehículos adentro y salida con cobro para el garitero, con `ExigeTurno`) en `apps/web/src/modulos/cochera/` y su página `panel/cochera`; sumar "Turno de caja" al menú del garitero

## Phase 9: Polish y despliegue

- [ ] T032 Pruebas de cada rol contra cada ruta nueva (SC-006) en `tests/pruebas-unitarias/api/rutas-eventos-y-cochera.test.ts`; actualizar la matriz de `rutas-caja-y-tienda.test.ts` con el turno del garitero
- [ ] T033 Pruebas end-to-end con axe (solicitud, aprobación con choques, pago y "Mis eventos", entradas, puerta en dos celulares, cochera) en `tests/pruebas-end-to-end/eventos.spec.ts` y `cochera.spec.ts`
- [ ] T034 Revisar cada escenario de `specs/008-eventos-y-cochera/quickstart.md` y anotar su prueba automática
- [ ] T035 Publicar y probar en `pichangaflow.online`

## Dependencies

Setup → Base común → US1 → US2 → US3 → US4 → US5 → US6 → Polish.

- US2 aprueba lo que crea US1. US3 cobra eventos aprobados en US2. US4 genera entradas de conciertos confirmados en US3. US5 valida las entradas de US4. US6 solo depende de la base común y del turno de caja de la 007.
- Cada historia se sube en su propia rama y su propio PR, en este orden.

## Parallel Examples

- Base común: T003, T004 y T005 a la vez.
- Cada historia: su prueba `[P]` primero, luego caso de uso → ruta → pantalla.

## Implementation Strategy

1. **MVP**: Setup, base común y US1: el complejo recibe y registra eventos con su total.
2. US2 y US3: los eventos se aprueban, apartan sus días, se cobran y vencen.
3. US4 y US5: los conciertos tienen entradas y control en la puerta.
4. US6: la cochera cobra en el turno del garitero.
5. Cada historia termina con sus pruebas en verde antes de pasar a la siguiente.
