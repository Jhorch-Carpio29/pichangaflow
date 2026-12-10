# Tasks: Panel global de la plataforma

**Input**: Design documents from `/specs/012-panel-global/`

## Phase 1: Setup

- [x] T001 Actualizar `.specify/memory/base-de-datos.md` con las tablas nuevas de control

## Phase 2: Foundational

- [x] T002 Migración 6 `panel_global` en `db/migrations/control/index.ts` y tablas en `esquema-control.ts`
- [x] T003 [P] Esquemas en `packages/shared/src/plataforma/index.ts`
- [x] T004 [P] Dominio `apps/api/src/domain/plataforma/plataforma.ts` (sumar meses, estado de suscripción, contexto global del chatbot) con pruebas en `tests/pruebas-unitarias/api/reglas-plataforma.test.ts`
- [x] T005 Puertos `apps/api/src/application/puertos/plataforma.ts`, repositorio `repositorio-plataforma.ts` y dependencias

## Phase 3: User Story 1 - Panel global (P1)

- [x] T006 [US1] Contar reservas (`separar.ts`, `mostrador.ts`) y ventas (`ventas.ts`) en `actividad_diaria` sin romper la operación
- [x] T007 [US1] Caso de uso y ruta `GET /api/plataforma/panel`
- [x] T008 [US1] Web: `resumen-global.tsx` renovado con totales, tabla por empresa y errores recientes

## Phase 4: User Story 2 - Auditoría global (P1)

- [x] T009 [US2] Caso de uso y ruta `GET /api/plataforma/auditoria` con filtros y páginas
- [x] T010 [US2] Web: página `/auditoria` del panel global

## Phase 5: User Story 3 - Planes (P2)

- [x] T011 [US3] Crear y editar planes (con auditoría); `GET /api/planes` con precio y límites
- [x] T012 [US3] Límite de personal activo en `gestionar-personal.ts`
- [x] T013 [US3] Web: sección de planes en `/planes`

## Phase 6: User Story 4 - Suscripciones (P2)

- [x] T014 [US4] Registrar pagos y listar vencimientos (con auditoría)
- [x] T015 [US4] Aviso por correo 7 días antes en la tarea diaria (`interface/programadas.ts`)
- [x] T016 [US4] Web: suscripciones y registro de pagos en `/planes`

## Phase 7: User Story 5 - Conocimiento general y robot global (P3)

- [x] T017 [US5] CRUD de fichas generales (con auditoría) y su uso en el chatbot de cada complejo
- [x] T018 [US5] Chat del panel global: `GET /api/plataforma/chatbot/inicio` y `POST /api/plataforma/chatbot` con límite propio
- [x] T019 [US5] Web: página `/conocimiento` y robot en el panel global

## Phase 8: Polish

- [x] T020 [P] Pruebas unitarias de rutas por rol en `tests/pruebas-unitarias/api/rutas-plataforma.test.ts`
- [x] T021 [P] Integración `tests/pruebas-de-integracion/plataforma.test.ts` (contador a la vez, pago que corre el vencimiento)
- [x] T022 [P] e2e `tests/pruebas-end-to-end/plataforma.spec.ts` con axe
- [ ] T023 Publicar y probar en producción (necesita permiso)

## Dependencies

Phase 2 bloquea todo. US1–US5 son independientes entre sí después de la Phase 2. MVP: US1 + US2.
