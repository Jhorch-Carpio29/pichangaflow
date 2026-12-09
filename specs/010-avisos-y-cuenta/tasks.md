# Tasks: Avisos y cuenta del cliente

**Input**: documentos de `specs/010-avisos-y-cuenta/`

**Pruebas**: obligatorias (constitución IV). Unitarias, integración con PostgreSQL real, end-to-end con axe y cada rol contra cada ruta.

## Phase 1: Setup

- [ ] T001 Actualizar `.specify/memory/base-de-datos.md` con `aviso`, `aviso_lectura`, `aviso_marca`, `cliente_empresa`, `usuario.celular` y la regla de eliminación de cuenta

## Phase 2: Foundational (bloquea las historias)

- [ ] T002 Migración 4 de control en `db/migrations/control/index.ts` y migración 8 de empresa en `db/migrations/tenant/index.ts`, más sus tablas en `apps/api/src/infrastructure/base-de-datos/esquema-control.ts` y `esquema-empresa.ts`
- [ ] T003 [P] Esquemas compartidos en `packages/shared/src/avisos/index.ts` y `packages/shared/src/cuenta/index.ts`, exportados desde `packages/shared/src/index.ts`; tipo en vivo `avisos` con `para` en `packages/shared/src/reservas/index.ts`
- [ ] T004 [P] Dominio: `apps/api/src/domain/avisos/avisos.ts` (quién ve cada destino, textos y enlaces por tipo, ventana del recordatorio) y `apps/api/src/domain/cuenta/cuenta.ts` (validar perfil, reglas de eliminación)
- [ ] T005 Puertos `apps/api/src/application/puertos/avisos.ts` y `cuenta.ts`, más `avisosDe(empresa)` y `cuenta` en `apps/api/src/application/dependencias.ts`
- [ ] T006 Dobles en memoria en `tests/pruebas-unitarias/api/dobles-avisos.ts` conectados en `dobles.ts`
- [ ] T007 [P] Pruebas unitarias del dominio en `tests/pruebas-unitarias/api/reglas-avisos.test.ts`

## Phase 3: US1 Campana de avisos (P1) 🎯 MVP

**Independent Test**: un cliente sube una captura y la campana del cajero suma 1 en menos de 2 s.

- [ ] T008 [US1] `apps/api/src/infrastructure/base-de-datos/repositorio-avisos.ts`: crear dentro de una transacción ya abierta, listar por cursor, contar sin leer (corte en 100), marcar uno y marcar todo
- [ ] T009 [US1] Crear avisos en la misma transacción en `repositorio-reservas.ts` (captura subida, decisión del pago, cancelación por cliente o complejo, reprogramación), en el repositorio de eventos (solicitud, aprobación, rechazo, cancelación) y en el de ventas e inventario (stock que cruza el mínimo); avisar en vivo `{ tipo: "avisos", para }` desde los casos de uso
- [ ] T010 [US1] Casos de uso `apps/api/src/application/casos-de-uso/avisos/avisos.ts` y rutas `apps/api/src/interface/http/rutas/avisos.ts`, registradas en `app.ts`
- [ ] T011 [P] [US1] Pruebas unitarias `tests/pruebas-unitarias/api/avisos.test.ts` y matriz de roles `rutas-avisos.test.ts`
- [ ] T012 [US1] Integración `tests/pruebas-de-integracion/avisos.test.ts`: aviso en la misma transacción, lectura por persona, RLS entre empresas, rol que no corresponde, 10 000 avisos bajo 1 s
- [ ] T013 [US1] Web: `apps/web/src/modulos/avisos/` (api con contador en vivo filtrado por `para`, campana con lista, "Ver más" y "Marcar todo") y campana en el encabezado de `apps/web/src/components/plantilla/`

## Phase 4: US2 Mi perfil (P1)

- [ ] T014 [US2] `repositorio-cuenta.ts` (perfil, cambio de correo con token, clave) y casos de uso `apps/api/src/application/casos-de-uso/cuenta/perfil.ts`; rutas en `apps/api/src/interface/http/rutas/cuenta.ts`
- [ ] T015 [P] [US2] Pruebas unitarias `tests/pruebas-unitarias/api/cuenta.test.ts` (perfil válido e inválido, correo en uso, enlace vencido, clave incorrecta, cierre de sesiones)
- [ ] T016 [US2] Web: `apps/web/src/modulos/cuenta/pantalla-perfil.tsx`, `app/complejo/[subdominio]/cuenta/perfil/page.tsx` y `cuenta/correo/confirmar/page.tsx`; el celular del perfil llena el formulario al separar

## Phase 5: US3 Historial (P1)

- [ ] T017 [US3] Registrar `cliente_empresa` al separar una reserva web y al pedir un evento (con candado de 1 día en Redis); llenado inicial en `apps/api/scripts/migrar.ts`
- [ ] T018 [US3] Historial por cursor en paralelo (máximo 5 empresas a la vez) en `casos-de-uso/cuenta/historial.ts`; empresas caídas en `faltan`
- [ ] T019 [US3] Integración `tests/pruebas-de-integracion/cuenta.test.ts`: historial de 3 empresas mezclado y paginado, filtro por empresa y año, llenado de `cliente_empresa`
- [ ] T020 [US3] Web: `pantalla-historial.tsx` y `cuenta/historial/page.tsx`

## Phase 6: US4 Correos de cancelación y recordatorio (P2)

- [ ] T021 [US4] Correo de cancelación (cliente o complejo) en `casos-de-uso/reservas/mis-reservas.ts` y en la cancelación del personal
- [ ] T022 [US4] Recordatorio: `recordar()` del repositorio con `update ... returning`, caso de uso `casos-de-uso/avisos/recordar.ts` y llamada en `apps/api/src/interface/programadas.ts` cada minuto; limpieza de avisos de más de 90 días cada día
- [ ] T023 [US4] Pruebas: unitarias de la ventana y del correo; integración con dos ejecuciones a la vez sin duplicados

## Phase 7: US5 Privacidad (P2)

- [ ] T024 [US5] Mis datos (JSON de todas sus empresas) y eliminación (validar, anonimizar en cada empresa, luego la base de control) en `casos-de-uso/cuenta/privacidad.ts`
- [ ] T025 [US5] Integración: tras eliminar, "Cliente eliminado" sin DNI, correo ni celular, los totales de reportes iguales y sin poder ingresar; con reserva futura, 409
- [ ] T026 [US5] Web: `pantalla-privacidad.tsx` y `cuenta/privacidad/page.tsx`

## Phase 8: US6 Favoritos (P3)

- [ ] T027 [US6] Rutas de favoritos y corazón en la página del complejo; favoritos arriba en Historial

## Phase 9: Polish

- [ ] T028 E2E `tests/pruebas-end-to-end/avisos-y-cuenta.spec.ts` con axe (campana en vivo, perfil, historial, privacidad, favorito)
- [ ] T029 Anotar en `quickstart.md` la prueba automática de cada escenario y quitar los "Próximamente" del cliente en las pruebas
- [ ] T030 Lint y batería completa (verificar, unitarias, integración, Playwright)
- [ ] T031 Publicar y probar en `pichangaflow.online`

## Dependencies

- Setup → Foundational → US1 … US6 → Polish.
- US2, US3 y US5 comparten `repositorio-cuenta.ts`, así que van en orden.
- US4 usa los avisos de US1.

## Implementation Strategy

MVP = US1 (campana). Luego US2 y US3 (P1), US4 y US5 (P2) y US6 (P3). Un solo PR al final, con todas las pruebas.
