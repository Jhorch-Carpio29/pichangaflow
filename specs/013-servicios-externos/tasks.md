# Tasks: Servicios externos

**Input**: [spec.md](spec.md), [plan.md](plan.md), [contracts/api.md](contracts/api.md)

## Phase 1: Base común

- [ ] T001 Esquemas, `esRucValido` y `describirClima` en packages/shared/src/externos/index.ts
- [ ] T002 Nombres con mayúscula inicial en apps/api/src/domain/externos/documentos.ts
- [ ] T003 Puertos `ConsultaDocumentos`, `FuenteClima`, `CacheExterna` y `LimiteConsultas` en apps/api/src/application/puertos/externos.ts y en dependencias.ts
- [ ] T004 Caché KV con vencimiento y límite en Redis en apps/api/src/infrastructure/externos/cache-externa.ts
- [ ] T005 Secretos opcionales de las 3 APIs en apps/api/src/infrastructure/config/entorno.ts y abrir-dependencias.ts
- [ ] T006 Códigos `documento_no_encontrado` (404) y `limite_consultas` (429)

## Phase 2: User Story 1 - DNI (P1)

- [ ] T007 [US1] Cadena de proveedores con plazo de 2 s en apps/api/src/infrastructure/externos/documentos-en-cadena.ts
- [ ] T008 [US1] `consultarDni` con caché y límite en apps/api/src/application/casos-de-uso/externos/consultas.ts
- [ ] T009 [US1] Ruta `GET /api/consultas/dni/{numero}` en apps/api/src/interface/http/rutas/externos.ts
- [ ] T010 [US1] `CampoDni` en apps/web/src/modulos/externos/campo-dni.tsx, usado en perfil, personal, mostrador y comprobante

## Phase 3: User Story 2 - RUC (P1)

- [ ] T011 [US2] `consultarRuc` y ruta `GET /api/consultas/ruc/{numero}`
- [ ] T012 [US2] `CampoRuc` en apps/web/src/modulos/externos/campo-ruc.tsx, usado en empresa y comprobante

## Phase 4: User Story 3 - Clima (P2)

- [ ] T013 [US3] Adaptador Open-Meteo en apps/api/src/infrastructure/externos/open-meteo.ts
- [ ] T014 [US3] `climaDelDia` y ruta `GET /api/publico/clima`
- [ ] T015 [US3] Clima del turno en la barra de separar (apps/web/src/modulos/externos/clima-del-turno.tsx)

## Phase 5: Pruebas y cierre

- [ ] T016 [P] Unitarias: reglas, proveedores, cadena, casos de uso y rutas en tests/pruebas-unitarias/api/externos.test.ts
- [ ] T017 [P] E2E con axe en tests/pruebas-end-to-end/externos.spec.ts
- [ ] T018 Guía de claves en infra/README.md y RF marcados en .specify/memory
- [ ] T019 Batería completa (verificar, unitarias ≥ 90 %, e2e)

## Dependencies

Phase 1 → US1 → US2 (reusa la cadena) · US3 independiente de US1 y US2 → Phase 5.
