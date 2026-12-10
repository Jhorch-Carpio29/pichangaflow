# Tasks: Pruebas de carga

**Input**: [spec.md](spec.md), [plan.md](plan.md)

## Phase 1: Base común

- [ ] T001 Script de cuentas de prueba en apps/api/scripts/preparar-carga.ts y `npm run preparar-carga`
- [ ] T002 Configuración, ingreso y búsqueda de turnos libres en tests/pruebas-de-carga/comun.js

## Phase 2: User Story 1 - Misma hora (P1)

- [ ] T003 [US1] Escenario con barrera de inicio, contadores 201/409 y limpieza en tests/pruebas-de-carga/misma-hora.js

## Phase 3: User Story 2 - Mezcla (P1)

- [ ] T004 [US2] Escenario con perfiles humo, carga y sostenida y umbrales en tests/pruebas-de-carga/mezcla.js

## Phase 4: Pulido

- [ ] T005 Guía y resultados en tests/pruebas-de-carga/README.md
- [ ] T006 Correr ambos escenarios en local con carga pequeña y anotar resultados
