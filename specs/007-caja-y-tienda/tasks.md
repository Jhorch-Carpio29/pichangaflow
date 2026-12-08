# Tasks: Caja y tienda

**Tests**: Obligatorios por el principio IV de la constitución.

## Phase 1: Setup

- [X] T001 Sumar a `.specify/memory/base-de-datos.md` el cliente de mostrador, el estado `no_se_presento`, los movimientos con signo (solo inserción) y la secuencia del comprobante
- [X] T002 [P] Sumar "Tienda" y "Turno de caja" al menú del admin en `apps/web/src/config/menus.ts`

## Phase 2: Base común (bloquea todas las historias)

- [X] T003 Crear la migración 4 de empresa (cambios a `reserva` y `devolucion`; `cliente_mostrador`, `turno_caja` con índice único parcial, `movimiento_caja`, `producto`, `movimiento_inventario`, `venta`, `venta_linea`, `comprobante` con su secuencia; RLS, permisos de `pf_empresa` y triggers de solo inserción) en `db/migrations/tenant/index.ts` y su esquema Drizzle en `apps/api/src/infrastructure/base-de-datos/esquema-empresa.ts`
- [X] T004 [P] Crear los esquemas zod compartidos de turno, movimiento, cliente de mostrador, reserva en mostrador y comprobante en `packages/shared/src/caja/`, y de producto, inventario y venta en `packages/shared/src/tienda/`; sumar los avisos `stock` y `caja` a `esquemaAvisoEnVivo` en `packages/shared/src/reservas/index.ts`
- [X] T005 [P] Crear el dominio de caja (esperado por medio, diferencia, vuelto, DNI y RUC válidos, inasistencia desde 15 minutos) en `apps/api/src/domain/caja/` y de tienda (producto válido, carrito, valor de inventario, stock bajo) en `apps/api/src/domain/tienda/`
- [X] T006 [P] Pruebas del dominio de caja y tienda en `tests/pruebas-unitarias/api/reglas-caja.test.ts`
- [X] T007 Crear los puertos `RepositorioCaja` (turnos, movimientos, clientes de mostrador, comprobantes) y `RepositorioTienda` (productos, inventario, ventas) en `apps/api/src/application/puertos/caja.ts` y `tienda.ts`, y sumarlos a `apps/api/src/application/dependencias.ts` (hecho el de caja; `RepositorioTienda` se crea con T020)
- [X] T008 Crear los repositorios en `apps/api/src/infrastructure/base-de-datos/repositorio-caja.ts` y `repositorio-tienda.ts`; conectarlos en `apps/api/src/infrastructure/abrir-dependencias.ts` y sus dobles en `tests/pruebas-unitarias/api/dobles.ts` (hecho el de caja; el de tienda se crea con T020)
- [X] T009 Pruebas de integración de la migración 4, la RLS de las tablas nuevas, un solo turno abierto por persona y 20 ventas simultáneas de la última unidad (SC-003) en `tests/pruebas-de-integracion/caja-y-tienda.test.ts`

## Phase 3: User Story 1 - Turno de caja (P1) 🎯 MVP

**Prueba independiente**: abrir con S/ 100, egreso de S/ 20, cerrar contando S/ 75 y ver −S/ 5.

- [X] T010 [P] [US1] Pruebas de abrir (uno por persona), ingresos y egresos, cerrar (esperado, diferencia, inmutable) y la lista del admin en `tests/pruebas-unitarias/api/turno-caja.test.ts`
- [X] T011 [US1] Crear los casos de uso del turno (abrir, movimiento, cerrar con bloqueo de la fila, listar y detalle) con auditoría y aviso `caja` en `apps/api/src/application/casos-de-uso/caja/turno.ts`
- [X] T012 [US1] Crear las rutas `/api/caja/turno*` y `/api/caja/turnos*` en `apps/api/src/interface/http/rutas/caja.ts` y registrarlas en `apps/api/src/interface/http/app.ts`
- [X] T013 [US1] Crear "Turno de caja" (abrir, resumen por medio, ingreso o egreso, cerrar contando), "Movimientos" y "Cierres de caja" del admin en `apps/web/src/modulos/caja/` y sus páginas en `apps/web/src/app/complejo/[subdominio]/panel/turno`, `panel/movimientos` y `panel/cierres`; un componente `ExigeTurno` que pide abrir el turno antes de cobrar

## Phase 4: User Story 2 - Reserva en mostrador con comprobante (P1)

**Prueba independiente**: cliente nuevo, turno libre de S/ 90 pagado con S/ 100, vuelto S/ 10, rojo en el mapa y comprobante.

- [X] T014 [P] [US2] Pruebas de clientes de mostrador (buscar, registrar, DNI repetido), reserva en mostrador (sin turno, ocupado, recibido menor, idempotente, sin anticipación mínima) y comprobante (correlativo, uno por cobro, RUC, envío) en `tests/pruebas-unitarias/api/mostrador.test.ts`
- [X] T015 [US2] Crear los casos de uso de clientes de mostrador y reserva en mostrador (reutiliza `elegirTurnosSeguidos`, el candado por cancha y `avisarCambio`) en `apps/api/src/application/casos-de-uso/caja/mostrador.ts`, y `reservarEnMostrador` en `apps/api/src/infrastructure/base-de-datos/repositorio-reservas.ts`
- [X] T016 [US2] Crear los casos de uso del comprobante (emitir, ver con datos del complejo, enviar por correo con la marca) en `apps/api/src/application/casos-de-uso/caja/comprobante.ts`
- [X] T017 [US2] Crear las rutas de clientes de mostrador, `POST /api/reservas/mostrador` y comprobantes en `apps/api/src/interface/http/rutas/mostrador.ts`
- [X] T018 [US2] Crear "Nueva reserva" (buscar por DNI, registrar, mapa del día con `MapaEnVivo`, turnos seguidos, cobro con vuelto) y la página del comprobante (impresión 80 mm y A4, correo y WhatsApp) en `apps/web/src/modulos/caja/mostrador/` y `apps/web/src/modulos/caja/comprobante/`, con sus páginas `panel/reservas/nueva` y `panel/turno/comprobantes/[numero]` (el comprobante cuelga del turno de caja: así el panel lo abre con la opción "Turno de caja")

## Phase 5: User Story 3 - Productos e inventario (P1)

**Prueba independiente**: crear "Agua 625 ml" stock 24, entrada 12, ajuste −1 y ver 35 con su historial.

- [X] T019 [P] [US3] Pruebas de productos (código repetido, desactivar, foto), inventario (filtro, valor, agotados) y movimientos (entrada, ajuste, nunca negativo, historial) en `tests/pruebas-unitarias/api/productos.test.ts`
- [X] T020 [US3] Crear los casos de uso de productos e inventario con auditoría y aviso `stock` en `apps/api/src/application/casos-de-uso/tienda/productos.ts` e `inventario.ts`
- [X] T021 [US3] Crear las rutas de productos e inventario en `apps/api/src/interface/http/rutas/productos.ts`
- [X] T022 [US3] Crear "Productos" (lista, formulario, foto, activar o desactivar) e "Inventario" (filtro por categoría, valor, agotados, entrada o ajuste, historial) en `apps/web/src/modulos/tienda/` (`pantalla-productos.tsx`, `pantalla-inventario.tsx`) y sus páginas `panel/productos` y `panel/inventario`

## Phase 6: User Story 4 - Tienda con carrito (P1)

**Prueba independiente**: escanear dos aguas, buscar una galleta, cobrar en efectivo y ver el stock descontado.

- [X] T023 [P] [US4] Pruebas de venta (sin turno, sin stock con lo que queda, producto inactivo, precio vigente, vuelto, idempotente, movimiento en el turno y en el inventario) en `tests/pruebas-unitarias/api/ventas.test.ts`
- [X] T024 [US4] Crear el caso de uso de vender (una transacción: venta, líneas, productos bloqueados en orden, movimiento de caja e inventario) con aviso `stock` en `apps/api/src/application/casos-de-uso/tienda/ventas.ts` y sus rutas `POST/GET /api/ventas` en `apps/api/src/interface/http/rutas/ventas.ts` (`GET /api/productos/codigo/:codigo` quedó en `rutas/productos.ts` con la US3)
- [X] T025 [US4] Crear el escáner (lector USB con Enter, `BarcodeDetector` y `@zxing/browser` bajo demanda) en `apps/web/src/modulos/tienda/escaner.tsx`
- [X] T026 [US4] Crear "Tienda" (buscar, carrito, cantidades con tope de stock, total, cobro con vuelto, stock bajo, comprobante) en `apps/web/src/modulos/tienda/pantalla-tienda.tsx` y su página `panel/tienda`; el cobro y el comprobante se comparten con el mostrador (`modulos/caja/cobro.tsx`, `comprobante/emitir-comprobante.tsx`)

## Phase 7: User Story 5 - El personal gestiona reservas (P2)

**Prueba independiente**: cancelar una pagada desde la agenda, marcar la devolución en efectivo y ver el esperado menor.

- [X] T027 [P] [US5] Pruebas de cancelar y reprogramar por el personal (dentro y fuera de plazo, diferencia cobrada en el turno), devoluciones (marcar hecha, efectivo resta del turno, doble clic) e inasistencia (antes y después de 15 minutos) en `tests/pruebas-unitarias/api/gestion-reservas.test.ts`
- [X] T028 [US5] Ampliar cancelar y reprogramar al personal en `apps/api/src/application/casos-de-uso/reservas/mis-reservas.ts`; crear devoluciones e inasistencia en `apps/api/src/application/casos-de-uso/caja/devoluciones.ts`; rutas en `apps/api/src/interface/http/rutas/reservas.ts` y `caja.ts`
- [X] T029 [US5] Sumar a la "Agenda del día" las acciones cancelar, reprogramar, inasistencia y WhatsApp al cliente, y la lista de devoluciones pendientes en "Turno de caja", en `apps/web/src/modulos/reservas/caja/` y `apps/web/src/modulos/caja/`

## Phase 8: User Story 6 - Anular ventas y stock en vivo (P2)

**Prueba independiente**: vender 2 aguas, anular como admin y ver stock y esperado como antes.

- [X] T030 [P] [US6] Pruebas de anular (solo admin, turno abierto, motivo, stock y movimiento negativo) en `tests/pruebas-unitarias/api/ventas.test.ts`
- [X] T031 [US6] Crear anular venta con auditoría en `apps/api/src/application/casos-de-uso/tienda/ventas.ts` y su ruta en `apps/api/src/interface/http/rutas/ventas.ts`
- [X] T032 [US6] Recargar tienda, inventario, turno y cierres con los avisos `stock` y `caja`; botón "Anular" en las ventas del turno para el admin, en `apps/web/src/modulos/tienda/` y `apps/web/src/modulos/caja/`

## Phase 9: Polish y despliegue

- [X] T033 Pruebas de cada rol contra cada ruta nueva (SC-006) en `tests/pruebas-unitarias/api/rutas-caja-y-tienda.test.ts`
- [X] T034 Pruebas end-to-end con axe (turno, mostrador con comprobante, tienda con escáner simulado, inventario, stock en vivo entre dos cajas, cierre) en `tests/pruebas-end-to-end/caja-y-tienda.spec.ts`
- [X] T035 Revisar cada escenario de `specs/007-caja-y-tienda/quickstart.md` y anotar su prueba automática
- [X] T036 Publicar y probar en `pichangaflow.online`

## Dependencies

Setup → Base común → US1 → US2 → US3 → US4 → US5 → US6 → Polish.

- US2 y US4 cobran dentro del turno de US1. US4 vende los productos de US3. US5 usa el turno para devoluciones y diferencias. US6 anula ventas de US4.
- Cada historia se sube en su propia rama y su propio PR, en este orden.

## Parallel Examples

- Base común: T004, T005 y T006 a la vez.
- Cada historia: su prueba `[P]` primero, luego caso de uso → ruta → pantalla.

## Implementation Strategy

1. **MVP**: Setup, base común y US1: el cajero abre, anota y cierra su caja.
2. US2: el complejo vende turnos en mostrador con comprobante.
3. US3 y US4: la tienda funciona con stock controlado.
4. US5 y US6: el personal resuelve casos y corrige errores sin descuadrar.
5. Cada historia termina con sus pruebas en verde antes de pasar a la siguiente.
