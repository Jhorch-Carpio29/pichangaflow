# Data Model: Dashboard y reportes

No hay tablas nuevas. Todo se lee de la base de cada empresa (`pf_<subdominio>`).

## Migración 7 (solo índices)

| Índice | Para |
|---|---|
| `movimiento_caja (creado_en)` | Ingresos por fecha |
| `pago (verificado_en) where estado = 'confirmado'` | Pagos en línea por fecha |
| `venta (creada_en)` | Productos vendidos por fecha |
| `auditoria (creado_en desc)` | Auditoría reciente |
| `auditoria (usuario_id, creado_en desc)` | Auditoría por persona |
| `reserva (usuario_id)` ya existe · `reserva (cliente_mostrador_id)` nuevo | Clientes frecuentes |

## Vistas que devuelve la API (en `packages/shared/src/reportes`)

**Filtros**: `desde`, `hasta` (fechas `AAAA-MM-DD` de Lima, máximo 366 días), `agrupar` (`dia` · `semana` · `mes`), `canchaId?`, `medio?` (`efectivo` · `yape` · `plin` · `culqi`), `usuarioId?`.

**Resumen del día**: `fecha`, `canchas[] { id, nombre, horasAbiertas, horasReservadas, porcentaje, cerrada }`, `ingresos { reservas, tienda, eventos, cochera, devoluciones, total, porMedio { efectivo, yape, plin, culqi } }`, `pagosPorVerificar`, `stockBajo[] { id, nombre, stock, minimo }`, `proximosEventos[] { id, tipo, primerDia, ultimoDia, estado }`, `turnosAbiertos[] { id, usuarioNombre, abiertoEn }`.

**Ingresos**: `periodos[] { inicio, reservas, tienda, eventos, cochera, devoluciones, total }`, `total`.

**Ocupación**: `celdas[] { diaSemana (1 lunes … 7 domingo), hora, horasAbiertas, horasReservadas, porcentaje }`.

**Rankings**: `canchas[] { id, nombre, horas, monto }`, `productos[] { id, nombre, unidades, monto }` (10 de cada uno).

**Cliente frecuente**: `clave`, `nombre`, `dni?`, `correo?`, `celular?`, `reservas`, `gasto`, `ultimaVisita?`, `inasistencias`. Página: `{ filas, total, pagina }`.

**Registro de auditoría**: `id`, `creadoEn`, `usuarioId`, `usuarioNombre`, `accion`, `texto` (en palabras claras), `antes?`, `despues?`. Página: `{ filas, hayMas }` (paginación por cursor `antesDe = id`).

## Acciones de auditoría nuevas

`pago.confirmar`, `pago.rechazar`, `reserva.cancelar`, `reserva.reprogramar`, `tarifa.editar`, `politica.editar`, `bloqueo.crear`, `bloqueo.eliminar`, `caja.cerrar`.
