# Tasks: Reservas y pagos

**Tests**: Obligatorios por el principio IV de la constitución.

`[MANUAL]` marca una tarea que hace el equipo en un panel. El sistema solo da los pasos.

## Phase 1: Setup

- [ ] T001 Sumar a `.specify/memory/base-de-datos.md` el historial de la reserva y los estados en español (`separada`, `por_verificar`, `pagada`, `vencida`, `cancelada`), y a `.specify/memory/arquitectura.md` las capturas en la carpeta privada `capturas/` servidas tras validar sesión
- [ ] T002 [P] Instalar `@upstash/redis` en `apps/api/package.json`; agregar en `apps/api/wrangler.jsonc` el Durable Object `SalaEmpresa` (con su migración) y el Cron Trigger de cada minuto; sumar `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` y `SALA_EMPRESA` a `apps/api/src/infrastructure/config/entorno.ts` y a `apps/api/.dev.vars.example`

## Phase 2: Base común (bloquea todas las historias)

- [ ] T003 Crear la migración 3 de empresa (extensión `btree_gist`, `reserva` con `EXCLUDE`, `pago`, `devolucion`, `reserva_historial`, RLS y permisos de `pf_empresa`) en `db/migrations/tenant/index.ts` y su esquema Drizzle en `apps/api/src/infrastructure/base-de-datos/esquema-empresa.ts`
- [ ] T004 [P] Crear los esquemas zod compartidos de reserva, pago, turno con disponibilidad y aviso en vivo en `packages/shared/src/reservas/`
- [ ] T005 [P] Crear la máquina de estados y las reglas (turnos seguidos, límite de separaciones, plazo de cancelación y de reprogramación, anticipación) en `apps/api/src/domain/reservas/`
- [ ] T006 [P] Pruebas del dominio de reservas en `tests/pruebas-unitarias/api/reglas-reservas.test.ts`
- [ ] T007 Ampliar `calcularTurnos` con las reservas activas (`en_proceso`, `reservado`) en `apps/api/src/domain/complejo/turnos.ts` y sus pruebas en `tests/pruebas-unitarias/api/turnos.test.ts`
- [ ] T008 Crear los puertos `RepositorioReservas`, `CandadoHorarios`, `SalaEnVivo` y `CacheDisponibilidad` en `apps/api/src/application/puertos/reservas.ts` y sumarlos a `apps/api/src/application/dependencias.ts`
- [ ] T009 Crear el repositorio de reservas (separar con vencimiento en la misma transacción, traducir el choque de `EXCLUDE`, historial) en `apps/api/src/infrastructure/base-de-datos/repositorio-reservas.ts`
- [ ] T010 [P] Crear los adaptadores de Upstash (candado `SET NX` y caché de disponibilidad, que no rompen si Redis falla) y sus versiones sin Redis en `apps/api/src/infrastructure/redis/`
- [ ] T011 [P] Crear el Durable Object `SalaEmpresa` (WebSocket con hibernación) y el adaptador que publica avisos en `apps/api/src/infrastructure/en-vivo/`, y exportarlo en `apps/api/src/index.ts`
- [ ] T012 Conectar todo en `apps/api/src/infrastructure/abrir-dependencias.ts`, sumar los dobles en `tests/pruebas-unitarias/api/dobles.ts` y la ruta `GET /api/en-vivo` en `apps/api/src/interface/http/rutas/en-vivo.ts`
- [ ] T013 [P] Crear la conexión en vivo del navegador (reintento con espera creciente y recarga al volver) en `apps/web/src/modulos/reservas/en-vivo.ts`
- [ ] T014 Pruebas de integración de la migración, la RLS y 50 separaciones simultáneas del mismo turno (SC-002) en `tests/pruebas-de-integracion/reservas.test.ts`

## Phase 3: User Story 1 - Ver la disponibilidad sin cuenta (P1) 🎯 MVP

**Prueba independiente**: sin ingresar, elegir una fecha y ver turnos con precio y el mapa en colores.

- [ ] T015 [P] [US1] Pruebas del caso de uso de disponibilidad (estados, se puede separar, caché que se borra) en `tests/pruebas-unitarias/api/disponibilidad.test.ts`
- [ ] T016 [US1] Crear el caso de uso de disponibilidad con caché corta en `apps/api/src/application/casos-de-uso/reservas/disponibilidad.ts` y la ruta `GET /api/publico/disponibilidad` en `apps/api/src/interface/http/rutas/publico.ts`
- [ ] T017 [US1] Crear el calendario del día por cancha y el mapa en vivo por hora (plano en modo lectura con colores) en `apps/web/src/modulos/reservas/disponibilidad/` y ponerlo en la página del complejo `apps/web/src/modulos/complejo/pagina-complejo.tsx`

## Phase 4: User Story 2 - Separar un turno y pagarlo (P1)

**Prueba independiente**: separar dos turnos seguidos, subir la captura y verla "por verificar".

- [ ] T018 [P] [US2] Pruebas de separar (sin sesión, correo sin confirmar, ocupado, límite, varios turnos, precio fijado) y de subir la captura (vencida, tipo, peso) en `tests/pruebas-unitarias/api/separar.test.ts`
- [ ] T019 [US2] Crear los casos de uso de separar y subir captura en `apps/api/src/application/casos-de-uso/reservas/separar.ts` y `pagar.ts`
- [ ] T020 [US2] Crear las rutas `POST /api/reservas`, `GET /api/reservas/:id`, `PUT/GET /api/reservas/:id/captura` en `apps/api/src/interface/http/rutas/reservas.ts`
- [ ] T021 [US2] Crear la tarea de cada minuto que vence separaciones de todas las empresas y avisa en vivo en `apps/api/src/interface/programadas.ts`
- [ ] T022 [US2] Crear la página `/reservar` (separa al volver de ingresar) y la pantalla de pago con QR, monto, cuenta regresiva y subida de captura en `apps/web/src/app/complejo/[subdominio]/reservar/` y `apps/web/src/modulos/reservas/pago/`

## Phase 5: User Story 3 - El cajero verifica los pagos (P1)

**Prueba independiente**: con una reserva por verificar, confirmarla y rechazar otra con motivo.

- [ ] T023 [P] [US3] Pruebas de verificar (confirmar, rechazar con motivo, doble decisión, correo con la marca, aviso por tiempo) en `tests/pruebas-unitarias/api/verificar.test.ts`
- [ ] T024 [US3] Crear los casos de uso de pagos por verificar, confirmar y rechazar, y la agenda del día en `apps/api/src/application/casos-de-uso/reservas/verificar.ts` y `agenda.ts`
- [ ] T025 [US3] Crear las rutas de pagos y agenda en `apps/api/src/interface/http/rutas/pagos.ts`
- [ ] T026 [US3] Crear "Pagos por verificar" (captura ampliable, resaltado por tiempo) y "Agenda del día" (mapa en vivo y lista) en `apps/web/src/modulos/reservas/caja/` y sus páginas en `apps/web/src/app/complejo/[subdominio]/panel/pagos` y `panel/agenda`; sumar "Pagos por verificar" al menú del admin en `apps/web/src/config/menus.ts`

## Phase 6: User Story 4 - Mis reservas (P2)

**Prueba independiente**: cancelar dentro del plazo y ver la devolución pendiente; intentarlo fuera del plazo.

- [ ] T027 [P] [US4] Pruebas de mis reservas, cancelar (con y sin devolución) y reprogramar (una vez, diferencia por cobrar, ocupado) en `tests/pruebas-unitarias/api/mis-reservas.test.ts`
- [ ] T028 [US4] Crear los casos de uso de mis reservas, cancelar y reprogramar en `apps/api/src/application/casos-de-uso/reservas/mis-reservas.ts` y sus rutas en `apps/api/src/interface/http/rutas/reservas.ts`
- [ ] T029 [US4] Crear "Mis reservas" con estados, retomar el pago, cancelar, reprogramar, Google Calendar, WhatsApp y Cómo llegar en `apps/web/src/modulos/reservas/mis-reservas/` y `apps/web/src/app/complejo/[subdominio]/cuenta/reservas/`

## Phase 7: User Story 5 - Todo en vivo (P2)

**Prueba independiente**: con dos pestañas abiertas, separar en una y verlo amarillo en la otra sin recargar.

- [ ] T030 [US5] Publicar un aviso en vivo en cada cambio de estado (separar, captura, confirmar, rechazar, vencer, cancelar, reprogramar, bloquear) y recargar al recibirlo en las pantallas de disponibilidad, pago, mis reservas, pagos por verificar y agenda

## Phase 8: Polish y despliegue

- [ ] T031 Pruebas de cada rol contra cada ruta nueva y de capturas ajenas (SC-006) en `tests/pruebas-unitarias/api/rutas-reservas.test.ts`
- [ ] T032 Pruebas end-to-end con axe (reservar sin cuenta, pagar, verificar, mis reservas y en vivo entre dos pestañas) en `tests/pruebas-end-to-end/reservas.spec.ts`
- [ ] T033 [MANUAL] Upstash: crear la base gratuita y cargar `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN` como secretos del back, según `infra/README.md`
- [ ] T034 Documentar el paso manual en `infra/README.md` y revisar cada escenario de `specs/006-reservas-y-pagos/quickstart.md`
- [ ] T035 Publicar y probar en `pichangaflow.online`

## Dependencies

Setup → Base común → US1 → US2 → US3 → US4 → US5 → Polish.

- US2 usa la disponibilidad de US1. US3 y US4 usan las reservas de US2. US5 conecta los avisos de todas.
- Cada historia se sube en su propia rama y su propio PR, en este orden.

## Parallel Examples

- Base común: T004, T005, T006, T010, T011 y T013 a la vez.
- Cada historia: su prueba `[P]` primero, luego caso de uso → ruta → pantalla.

## Implementation Strategy

1. **MVP**: Setup, base común y US1: cualquiera ve la disponibilidad real en vivo.
2. US2 y US3: el complejo ya vende turnos y los verifica.
3. US4 y US5: autonomía del cliente y todo sincronizado.
4. Cada historia termina con sus pruebas en verde antes de pasar a la siguiente.
