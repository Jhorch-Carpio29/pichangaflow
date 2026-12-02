# Tasks: Empresas y subdominios

**Input**: Documentos de `specs/002-empresas-subdominios/`

**Tests**: Obligatorios por el principio IV de la constitución.

## Phase 1: Setup

- [X] T001 Agregar dependencias y comandos `migrar` y `crear-admin` en `package.json` y `apps/api/package.json`
- [X] T002 Actualizar `apps/api/.dev.vars.example` con `CONFIAR_HOST_REENVIADO`

## Phase 2: Foundational

- [X] T003 [P] Crear migraciones de control en `db/migrations/control/` y de empresa en `db/migrations/tenant/`
- [X] T004 [P] Crear esquemas compartidos y lectura de subdominio en `packages/shared/src/empresa/` y `packages/shared/src/subdominio/`
- [X] T005 [P] Crear pruebas de reglas compartidas en `tests/pruebas-unitarias/web/empresa-compartida.test.ts`
- [X] T006 Crear errores de negocio en `apps/api/src/domain/errores.ts`
- [X] T007 Crear conexiones, esquema Drizzle y migrador en `apps/api/src/infrastructure/base-de-datos/`
- [X] T008 Crear los comandos en `apps/api/scripts/migrar.ts` y `apps/api/scripts/crear-admin.ts`

## Phase 3: User Story 1 - Ingreso del Admin Global (P1) 🎯 MVP

**Independent Test**: Sin sesión se ve el ingreso; con la clave correcta se entra.

- [X] T009 [P] [US1] Pruebas de ingreso, bloqueo y sesión en `tests/pruebas-unitarias/api/acceso.test.ts`
- [X] T010 [US1] Crear reglas en `apps/api/src/domain/acceso/` y puertos en `apps/api/src/application/puertos/`
- [X] T011 [US1] Crear casos de uso en `apps/api/src/application/casos-de-uso/acceso/`
- [X] T012 [US1] Crear hash y tokens en `apps/api/src/infrastructure/seguridad/` y repositorios de acceso en `apps/api/src/infrastructure/base-de-datos/`
- [X] T013 [US1] Crear rutas y middleware en `apps/api/src/interface/http/rutas/acceso.ts` y `apps/api/src/interface/http/middleware/`
- [X] T014 [US1] Crear `apps/web/src/proxy.ts` y el proveedor de datos en `apps/web/src/lib/`
- [X] T015 [US1] Crear ingreso y panel protegido en `apps/web/src/modulos/acceso/` y `apps/web/src/app/global/`

## Phase 4: User Story 2 - Crear empresas (P1)

**Independent Test**: Crear una empresa y encontrar su base preparada.

- [X] T016 [P] [US2] Pruebas de la entidad y del alta en `tests/pruebas-unitarias/api/empresas.test.ts`
- [X] T017 [US2] Crear la entidad en `apps/api/src/domain/empresa/` y sus puertos en `apps/api/src/application/puertos/`
- [X] T018 [US2] Crear casos de uso de alta y reintento en `apps/api/src/application/casos-de-uso/empresas/`
- [X] T019 [US2] Crear repositorios, auditoría y aprovisionador en `apps/api/src/infrastructure/base-de-datos/`
- [X] T020 [US2] Crear rutas en `apps/api/src/interface/http/rutas/empresas.ts`
- [X] T021 [US2] Prueba de integración del alta y del aislamiento en `tests/pruebas-de-integracion/empresas.test.ts`
- [X] T022 [US2] Crear el formulario en `apps/web/src/modulos/empresas/`

## Phase 5: User Story 3 - Reconocer la empresa (P2)

**Independent Test**: Abrir subdominios activos, suspendidos e inexistentes.

- [X] T023 [US3] Crear caso de uso y ruta de empresa actual en `apps/api/src/application/casos-de-uso/empresas/` y `apps/api/src/interface/http/rutas/empresa-actual.ts`
- [X] T024 [US3] Crear la página en `apps/web/src/modulos/complejo/` y `apps/web/src/app/complejo/[subdominio]/`

## Phase 6: User Story 4 - Administrar empresas (P2)

**Independent Test**: Editar, suspender y reactivar una empresa.

- [X] T025 [US4] Crear casos de uso de listar, editar y cambiar estado en `apps/api/src/application/casos-de-uso/empresas/`
- [X] T026 [US4] Crear lista, detalle y acciones en `apps/web/src/modulos/empresas/` y `apps/web/src/app/global/`
- [X] T027 [US4] Mostrar "Próximamente" en las opciones sin pantalla en `apps/web/src/app/global/[...resto]/page.tsx`

## Phase 7: Polish

- [X] T028 Crear pruebas end-to-end en `tests/pruebas-end-to-end/empresas.spec.ts`
- [X] T029 Actualizar `README.md`, `db/README.md` y CI en `.github/workflows/ci.yml`
- [X] T030 Ejecutar todas las pruebas y revisar cada pantalla según `specs/002-empresas-subdominios/quickstart.md`

## Dependencies

Setup → Foundational → US1 → US2 → US3 → US4 → Polish. US3 y US4 necesitan empresas creadas.

## Parallel Example

```text
Foundational: T003, T004 y T005 tocan archivos distintos.
```

## Implementation Strategy

Primero se protege el acceso. Luego se crean empresas y se comprueba el aislamiento. Al final se agregan los avisos y la gestión. En cada historia, las pruebas van antes que el código.
