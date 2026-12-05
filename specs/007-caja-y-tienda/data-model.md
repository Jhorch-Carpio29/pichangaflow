# Data Model: Caja y tienda

Base de cada empresa, migración 4. Toda tabla lleva `empresa_id`, RLS forzada y permisos para `pf_empresa`. Montos en céntimos; fechas con zona horaria.

## Cambios a tablas de la 006

| Tabla | Cambio |
|---|---|
| `reserva` | `usuario_id` y `cliente_correo` opcionales; nuevo `cliente_mostrador_id`; estado nuevo `no_se_presento`; nuevo `cobrada_por` (quién la cobró en mostrador) |
| `devolucion` | Nuevos `medio`, `hecha_por`, `hecha_en`, `turno_id` |

## Tablas nuevas

| Tabla | Campos | Reglas |
|---|---|---|
| `cliente_mostrador` | `id`, `dni` (8 dígitos), `nombre`, `celular`, `correo`, `creado_en` | `dni` único en la empresa |
| `turno_caja` | `id`, `usuario_id`, `usuario_nombre`, `inicial`, `estado` (`abierto`, `cerrado`), `abierto_en`, `cerrado_en`, `esperado` y `contado` por medio (`efectivo`, `yape`, `plin`) | Un solo turno `abierto` por usuario (índice único parcial). Cerrado no se modifica |
| `movimiento_caja` | `id`, `turno_id`, `tipo` (`reserva`, `diferencia`, `venta`, `ingreso`, `egreso`, `devolucion`, `anulacion`), `medio`, `monto` (con signo), `motivo`, `reserva_id`, `venta_id`, `devolucion_id`, `numero_operacion`, `creado_por`, `creado_en` | Solo inserción. `ingreso`, `egreso` y `devolucion` solo en efectivo |
| `producto` | `id`, `nombre`, `categoria` (`bebidas`, `snacks`, `golosinas`, `cervezas`, `otros`), `codigo`, `precio`, `costo`, `foto_clave`, `stock`, `stock_minimo`, `activo`, `creado_en` | `codigo` único; `stock >= 0`; precio y costo `>= 0` |
| `movimiento_inventario` | `id`, `producto_id`, `tipo` (`inicial`, `entrada`, `ajuste`, `venta`, `anulacion`), `cantidad` (con signo), `stock_despues`, `motivo`, `venta_id`, `usuario_id`, `creado_en` | Solo inserción |
| `venta` | `id` (lo genera el navegador), `turno_id`, `total`, `medio`, `recibido`, `numero_operacion`, `estado` (`cobrada`, `anulada`), `motivo_anulacion`, `anulada_por`, `anulada_en`, `creada_por`, `creada_en` | Solo se anula si su turno sigue abierto |
| `venta_linea` | `venta_id`, `producto_id`, `nombre`, `cantidad` (> 0), `precio` | Copia del nombre y del precio al cobrar |
| `comprobante` | `numero` (secuencia), `venta_id` o `reserva_id`, `documento_tipo` (`dni`, `ruc` o nulo), `documento_numero`, `cliente_nombre`, `detalle` (líneas), `total`, `medio`, `emitido_por`, `emitido_en` | Uno por cobro; copia fija |

## Estados

```text
turno_caja:   abierto ──cerrar──▶ cerrado
venta:        cobrada ──anular (admin, turno abierto)──▶ anulada
reserva:      pagada ──inasistencia (≥ 15 min del inicio)──▶ no_se_presento
devolucion:   pendiente ──marcar hecha──▶ hecha
```

## Cálculo del cierre

```text
esperado.efectivo = inicial + Σ monto (medio = efectivo)
esperado.yape     = Σ monto (medio = yape)
esperado.plin     = Σ monto (medio = plin)
diferencia        = contado − esperado (por medio)
```

## Avisos en vivo nuevos

| Aviso | Cuándo |
|---|---|
| `{ tipo: "stock" }` | Venta, anulación, entrada, ajuste, producto creado, editado o desactivado |
| `{ tipo: "caja" }` | Apertura, cierre, ingreso, egreso o devolución hecha |
