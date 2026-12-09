# Tasks: Chatbot con IA

**Input**: Design documents from `/specs/011-chatbot/`

## Phase 1: Setup

- [x] T001 Actualizar `.specify/memory/base-de-datos.md` (`uso_chatbot`, `conocimiento`, sin Vectorize por ahora) y quitar "Chatbot" del menú del admin en `apps/web/src/config/menus.ts` (pasa a "Base de conocimiento")

## Phase 2: Foundational

- [x] T002 Migración 5 de control y 9 de empresa en `db/migrations/`, con sus tablas en `esquema-control.ts` y `esquema-empresa.ts`
- [x] T003 [P] Esquemas en `packages/shared/src/chatbot/index.ts`
- [x] T004 [P] Dominio `apps/api/src/domain/chatbot/chatbot.ts`: fechas mencionadas, límites, instrucciones y contexto en texto
- [x] T005 Puertos `apps/api/src/application/puertos/chatbot.ts` y dependencias `asistente`, `conocimientoDe(empresa)`, `usoChatbot`
- [x] T006 [P] Pruebas del dominio en `tests/pruebas-unitarias/api/reglas-chatbot.test.ts`

## Phase 3: User Story 1+2 - Preguntar y disponibilidad (P1)

- [x] T007 [US1] Adaptador `apps/api/src/infrastructure/ia/asistente-workers-ai.ts` (streaming, AI Gateway opcional) y `SinAsistente`; binding `AI` en `wrangler.jsonc` y `entorno.ts`
- [x] T008 [US1] Caso de uso `casos-de-uso/chatbot/preguntar.ts`: contexto público + tarifas + políticas + conocimiento + disponibilidad de las fechas mencionadas
- [x] T009 [US1] Rutas `POST /api/chatbot` (streaming) y `GET /api/chatbot/inicio` en `interface/http/rutas/chatbot.ts`
- [x] T010 [P] [US1] Pruebas unitarias `tests/pruebas-unitarias/api/chatbot.test.ts` (contexto sin datos personales, otra empresa, disponibilidad, streaming)
- [x] T011 [US1] Web: `apps/web/src/modulos/chatbot/` (botón flotante animado con `prefers-reduced-motion`, ventana de chat, enlaces internos "Reservar", WhatsApp) en la página del complejo y en el panel del cliente

## Phase 4: User Story 3 - Límite (P2)

- [x] T012 [US3] `uso-chatbot.ts` con conteo atómico; 429 con WhatsApp
- [x] T013 [US3] Integración `tests/pruebas-de-integracion/chatbot.test.ts`: 40 pedidos a la vez cuentan 40; RLS de `conocimiento`

## Phase 5: User Story 4 - Base de conocimiento (P2)

- [x] T014 [US4] Repositorio, casos de uso y rutas `/api/conocimiento` (solo admin, máximo 30)
- [x] T015 [US4] Web: pantalla `modulos/chatbot/pantalla-conocimiento.tsx` y `panel/conocimiento/page.tsx`
- [x] T016 [P] [US4] Matriz de roles `tests/pruebas-unitarias/api/rutas-chatbot.test.ts`

## Phase 5b: User Story 5 - Asistente según el rol (P2)

- [ ] T021 [US5] Dominio: guía del menú y resumen del día por rol en `apps/api/src/domain/chatbot/chatbot.ts`
- [ ] T022 [US5] `preguntar.ts` lee el rol de la sesión y agrega su resumen (reutiliza el resumen del dashboard sin exigir admin)
- [ ] T023 [US5] Web: robot en todos los paneles; saludo y ejemplos según el rol
- [ ] T024 [P] [US5] Pruebas: unitarias por rol (sin ingresos para cajero y garitero, sin datos de clientes) y e2e del robot en el panel del cajero

## Phase 6: Polish

- [x] T017 E2E `tests/pruebas-end-to-end/chatbot.spec.ts` con axe (robot, chat por partes, límite, conocimiento, sin robot en el personal)
- [x] T018 Anotar en `quickstart.md` la prueba de cada escenario; AI Gateway y binding en `infra/README.md`
- [x] T019 Lint y batería completa
- [ ] T020 Publicar y probar en `pichangaflow.online` (set de 50 preguntas y 20 ataques)
