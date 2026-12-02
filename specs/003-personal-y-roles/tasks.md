# Tasks: Personal, clientes y roles

**Tests**: Obligatorios por el principio IV de la constitución.

## Phase 1: Setup y base

- [X] T001 Crear la migración 2 en `db/migrations/control/index.ts` y ampliar `apps/api/src/infrastructure/base-de-datos/esquema-control.ts`
- [X] T002 [P] Crear esquemas compartidos de cuentas y personal en `packages/shared/src/acceso/` y `packages/shared/src/personal/`
- [X] T003 [P] Agregar `.gitattributes` para fijar los finales de línea

## Phase 2: User Story 1 - Ingreso por rol (P1) 🎯 MVP

- [X] T004 [P] [US1] Pruebas de roles y sesiones en `tests/pruebas-unitarias/api/roles.test.ts`
- [X] T005 [US1] Crear roles y vigencias en `apps/api/src/domain/acceso/` y puertos en `apps/api/src/application/puertos/acceso.ts`
- [X] T006 [US1] Generalizar ingreso y sesión en `apps/api/src/application/casos-de-uso/acceso/`
- [X] T007 [US1] Ampliar repositorios en `apps/api/src/infrastructure/base-de-datos/repositorios-acceso.ts`
- [X] T008 [US1] Ampliar middleware y rutas en `apps/api/src/interface/http/`
- [X] T009 [US1] Crear ingreso y panel por rol en `apps/web/src/modulos/acceso/` y `apps/web/src/app/complejo/[subdominio]/`

## Phase 3: User Story 2 y 3 - Invitaciones y personal (P1)

- [X] T010 [P] [US2] Pruebas de invitaciones y personal en `tests/pruebas-unitarias/api/personal.test.ts`
- [X] T011 [US2] Crear el puerto de correo y su adaptador de consola en `apps/api/src/infrastructure/correo/`
- [X] T012 [US2] Crear casos de uso de enlaces en `apps/api/src/application/casos-de-uso/acceso/enlaces.ts`
- [X] T013 [US2] Crear casos de uso de personal en `apps/api/src/application/casos-de-uso/personal/`
- [X] T014 [US2] Crear rutas de personal y enlaces en `apps/api/src/interface/http/rutas/`
- [X] T015 [US2] Crear la pantalla de personal en `apps/web/src/modulos/personal/`
- [X] T016 [US3] Agregar la invitación del admin en `apps/web/src/modulos/empresas/` y su ruta en el back

## Phase 4: User Story 4 y 5 - Clientes y recuperación (P2)

- [X] T017 [US4] Crear registro de clientes en el back y la pantalla en `apps/web/src/modulos/acceso/`
- [X] T018 [US5] Crear recuperación y cierre de todas las sesiones, en el back y en el front

## Phase 5: Polish

- [X] T019 Pruebas de integración en `tests/pruebas-de-integracion/acceso.test.ts`
- [X] T020 Pruebas end-to-end en `tests/pruebas-end-to-end/roles.spec.ts`
- [X] T021 Actualizar documentación y revisar cada pantalla según `specs/003-personal-y-roles/quickstart.md`

## Dependencies

Base → US1 → US2/US3 → US4/US5 → Polish.
