# Data Model: Avisos y cuenta del cliente

## Base de control · migración 4

**usuario** (cambios): `celular text null` (9 dígitos, empieza en 9) y `eliminado_en timestamptz null`.

**token_acceso** (cambios): el tipo acepta `cambio_correo`; nueva columna `dato text null` (el correo nuevo).

**cliente_empresa**: `usuario_id uuid → usuario`, `empresa_id uuid → empresa`, `reservo_en timestamptz null`, `favorito boolean default false`, `favorito_en timestamptz null`. PK (`usuario_id`, `empresa_id`). Índice (`usuario_id`).

## Base de cada empresa · migración 8

**aviso**:

| Columna | Tipo | Notas |
|---|---|---|
| `id` | bigint identidad | |
| `empresa_id` | uuid | RLS |
| `para_usuario` | uuid null | |
| `para_rol` | text null | `caja` o `admin` |
| `tipo` | text | ver abajo |
| `texto` | text | |
| `enlace` | text | ruta dentro del subdominio |
| `creado_en` | timestamptz | |

Check: exactamente uno de `para_usuario` y `para_rol`. Índices: (`para_usuario`, `creado_en desc`) y (`para_rol`, `creado_en desc`).

**aviso_lectura**: `aviso_id → aviso on delete cascade`, `usuario_id`, `leido_en`. PK (`aviso_id`, `usuario_id`).

**aviso_marca**: `usuario_id` PK, `leido_hasta timestamptz`.

**reserva** (cambio): `recordatorio_para timestamptz null`. Índice parcial `(lower(rango)) where estado = 'pagada' and recordatorio_para is null`.

Todas con RLS por `empresa_id`, igual que las demás.

## Tipos de aviso

| Tipo | Destino | Texto | Enlace |
|---|---|---|---|
| `pago.por_verificar` | rol `caja` | "Nuevo pago por verificar: {cancha}, {fecha y hora}" | `/panel/pagos` |
| `reserva.cancelada_por_cliente` | rol `caja` | "{cliente} canceló su reserva de {cancha}, {fecha}" | `/panel/agenda?fecha=` |
| `evento.solicitado` | rol `admin` | "Nueva solicitud de evento: {nombre}" | `/panel/eventos/solicitudes` |
| `stock.bajo` | rol `admin` | "{producto} llegó a su stock mínimo ({stock})" | `/panel/inventario` |
| `pago.confirmado` / `pago.rechazado` | cliente | "Confirmamos tu pago…" / "No pudimos confirmar tu pago: {motivo}" | `/cuenta/reservas/{id}` |
| `reserva.cancelada` / `reserva.reprogramada` | cliente | "El complejo canceló tu reserva…" / "Tu reserva pasó a…" | `/cuenta/reservas/{id}` |
| `evento.aprobado` / `evento.rechazado` / `evento.cancelado` | cliente | texto del evento | `/cuenta/eventos` |
| `reserva.recordatorio` | cliente | "Tu turno en {cancha} empieza a las {hora}" | `/cuenta/reservas/{id}` |

## Quién ve qué

| Rol actual | Ve los avisos con |
|---|---|
| admin | `para_usuario` = su id, `para_rol` = `caja` y `para_rol` = `admin` |
| cajero | `para_usuario` = su id y `para_rol` = `caja` |
| garitero y cliente | `para_usuario` = su id |

**Sin leer** = visible, `creado_en > leido_hasta` y sin fila en `aviso_lectura`.
