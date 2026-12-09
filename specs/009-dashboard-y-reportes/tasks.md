# Tasks: Dashboard y reportes

**Tests**: Obligatorios por el principio IV de la constitución.

## Phase 1: Setup

- [ ] T001 Actualizar `.specify/memory/base-de-datos.md` con los índices de la migración 7 y las acciones de auditoría nuevas

## Phase 2: Base común (bloquea todas las historias)

- [ ] T002 Crear la migración 7 de empresa (solo índices: `movimiento_caja (creado_en)`, `pago (verificado_en) where estado = 'confirmado'`, `venta (creada_en)`, `auditoria (creado_en desc)`, `auditoria (usuario_id, creado_en desc)`, `reserva (cliente_mostrador_id)`) en `db/migrations/tenant/index.ts`
- [ ] T003 [P] Crear los esquemas zod compartidos de filtros, resumen del día, ingresos, ocupación, rankings, clientes y auditoría en `packages/shared/src/reportes/index.ts` y exportarlos en `packages/shared/src/index.ts`
- [ ] T004 [P] Crear el dominio de reportes (rango válido de hasta 366 días, periodos día/semana lunes-domingo/mes con relleno en cero, porcentaje de ocupación sin dividir entre cero, texto de cada acción de auditoría) en `apps/api/src/domain/reportes/reportes.ts`
- [ ] T005 [P] Pruebas del dominio de reportes en `tests/pruebas-unitarias/api/reglas-reportes.test.ts`
- [ ] T006 Crear el puerto `RepositorioReportes` en `apps/api/src/application/puertos/reportes.ts` y sumarlo a `apps/api/src/application/dependencias.ts`
- [ ] T007 Crear `apps/api/src/infrastructure/base-de-datos/repositorio-reportes.ts` (consultas de agregación en hora de Lima), conectarlo en `apps/api/src/infrastructure/abrir-dependencias.ts` y su doble en `tests/pruebas-unitarias/api/dobles-reportes.ts`
- [ ] T008 [P] Crear los gráficos SVG accesibles (barras y mapa de calor, con tabla de datos) en `apps/web/src/components/graficos/` y la utilidad de CSV (BOM, comillas, 2 decimales) en `apps/web/src/lib/csv.ts`, con pruebas en `tests/pruebas-unitarias/web/csv.test.ts`

## Phase 3: User Story 1 - Dashboard del día en vivo (P1) 🎯 MVP

**Prueba independiente**: reserva de 2 h (S/ 100) y venta de S/ 10 → cancha 1 al 14 %, total S/ 110; otra venta sube el total sin recargar.

- [ ] T009 [P] [US1] Pruebas de `verHoy` (ocupación con cancha cerrada, ingresos por origen y medio con devolución restada, pagos por verificar, stock bajo, próximos 7 días, turnos abiertos, solo admin) en `tests/pruebas-unitarias/api/reportes.test.ts`
- [ ] T010 [US1] Crear el caso de uso `verHoy` en `apps/api/src/application/casos-de-uso/reportes/reportes.ts`
- [ ] T011 [US1] Crear la ruta `GET /api/reportes/hoy` en `apps/api/src/interface/http/rutas/reportes.ts` y registrarla en `apps/api/src/interface/http/app.ts`
- [ ] T012 [US1] Crear el dashboard (tarjetas de ingresos, ocupación por cancha, listas con enlace, recarga en vivo agrupada por segundo) en `apps/web/src/modulos/reportes/` y reemplazar "Próximamente" en `apps/web/src/app/complejo/[subdominio]/panel/page.tsx`

## Phase 4: User Story 2 - Reportes de ingresos y ocupación con filtros y exportación (P1)

**Prueba independiente**: dos semanas agrupadas por semana, la suma de las barras es el total; filtrar por Yape; el CSV suma lo mismo.

- [ ] T013 [P] [US2] Pruebas de `verIngresos`, `verOcupacion` y `verRankings` (periodos en cero, filtros, rango inválido, ventas anuladas fuera) en `tests/pruebas-unitarias/api/reportes.test.ts`
- [ ] T014 [US2] Crear los casos de uso `verIngresos`, `verOcupacion` y `verRankings` en `apps/api/src/application/casos-de-uso/reportes/reportes.ts`
- [ ] T015 [US2] Crear las rutas `GET /api/reportes/ingresos`, `/ocupacion` y `/rankings` en `apps/api/src/interface/http/rutas/reportes.ts`
- [ ] T016 [US2] Crear la pantalla "Reportes" (rango, agrupación, filtros visibles, gráficos, rankings, CSV e impresión con `@media print`) en `apps/web/src/modulos/reportes/` y su página `panel/reportes/page.tsx`

## Phase 5: User Story 3 - Clientes frecuentes (P2)

**Prueba independiente**: un cliente con 3 reservas (S/ 150) y una inasistencia sale primero al ordenar por reservas.

- [ ] T017 [P] [US3] Pruebas de `listarClientes` (orden, búsqueda por nombre, DNI o correo, paginación) en `tests/pruebas-unitarias/api/reportes.test.ts`
- [ ] T018 [US3] Crear el caso de uso y la ruta `GET /api/reportes/clientes` en `apps/api/src/application/casos-de-uso/reportes/reportes.ts` y `apps/api/src/interface/http/rutas/reportes.ts`
- [ ] T019 [US3] Crear la pantalla "Clientes" con orden, búsqueda, páginas y CSV en `apps/web/src/modulos/reportes/` y su página `panel/clientes/page.tsx`

## Phase 6: User Story 4 - Auditoría de la empresa (P2)

**Prueba independiente**: un pago rechazado por Carlos aparece al filtrar por Carlos, con fecha y motivo.

- [ ] T020 [US4] Registrar en `auditoria`, dentro de la misma transacción, `pago.confirmar`, `pago.rechazar`, `reserva.cancelar`, `reserva.reprogramar`, `tarifa.editar`, `politica.editar`, `bloqueo.crear`, `bloqueo.eliminar` y `caja.cerrar` en los repositorios de `apps/api/src/infrastructure/base-de-datos/` (y en sus dobles)
- [ ] T021 [P] [US4] Pruebas de `listarAuditoria` (filtros, cursor, nombres del personal, textos claros) en `tests/pruebas-unitarias/api/reportes.test.ts`
- [ ] T022 [US4] Crear el caso de uso y la ruta `GET /api/auditoria` en `apps/api/src/application/casos-de-uso/reportes/auditoria.ts` y `apps/api/src/interface/http/rutas/reportes.ts`
- [ ] T023 [US4] Crear la pantalla "Auditoría" con filtros, detalle y "Ver más" en `apps/web/src/modulos/reportes/` y su página `panel/auditoria/page.tsx`

## Phase 7: Polish y despliegue

- [ ] T024 Pruebas de integración (sumas contra los turnos de caja, borde de medianoche en Lima, devoluciones y anulaciones, auditoría nueva, RLS entre empresas, reporte de 366 días con datos sembrados en menos de 1 s) en `tests/pruebas-de-integracion/reportes.test.ts`
- [ ] T025 Cada rol contra cada ruta nueva (SC-006) en `tests/pruebas-unitarias/api/rutas-reportes.test.ts`
- [ ] T026 Pruebas end-to-end con axe (dashboard en vivo, reportes con filtros, CSV e impresión, clientes, auditoría) en `tests/pruebas-end-to-end/reportes.spec.ts`
- [ ] T027 Revisar cada escenario de `specs/009-dashboard-y-reportes/quickstart.md` y anotar su prueba automática
- [ ] T028 Publicar y probar en `pichangaflow.online`

## Dependencies

Setup → Base común → US1 → US2 → US3 → US4 → Polish.

- US1 y US2 comparten el repositorio y las rutas; US3 y US4 solo dependen de la base común. La auditoría nueva (T020) toca repositorios de features anteriores.
- Cada historia se sube en su propio PR, en este orden.

## Parallel Examples

- Base común: T003, T004, T005 y T008 a la vez.
- Cada historia: su prueba `[P]` primero, luego caso de uso → ruta → pantalla.

## Implementation Strategy

1. **MVP**: Setup, base común y US1: el admin ve su día en vivo.
2. US2: reportes con filtros, CSV e impresión.
3. US3 y US4: clientes frecuentes y auditoría completa.
4. Cada historia termina con sus pruebas en verde antes de pasar a la siguiente.
