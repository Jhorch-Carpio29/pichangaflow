# Contrato: API de caja y tienda

Se suma a [la API de la 006](../../006-reservas-y-pagos/contracts/api.md). Errores con `{ codigo, mensaje }`. Todas las rutas van en la dirección del complejo y piden sesión.

**Permisos**: CJ = Cajero · AE = Admin de empresa. El garitero y el cliente reciben 403 en todas.

## Turno de caja

| Ruta | Quién | Éxito | Errores |
|---|---|---|---|
| `GET /api/caja/turno` | CJ, AE | 200 con su turno abierto y su resumen por medio, o `null` | — |
| `POST /api/caja/turno` | CJ, AE | 201 con el turno abierto (cuerpo `{ inicial }`) | 409 ya tiene uno abierto · 422 |
| `POST /api/caja/turno/movimientos` | CJ, AE | 201 con el movimiento (cuerpo `{ tipo: "ingreso" \| "egreso", monto, motivo }`) | 409 sin turno · 422 |
| `GET /api/caja/turno/movimientos` | CJ, AE | 200 con los movimientos de su turno abierto | 409 sin turno |
| `POST /api/caja/turno/cerrar` | CJ, AE | 200 con el turno cerrado, esperado, contado y diferencia (cuerpo `{ contado: { efectivo, yape, plin } }`) | 409 sin turno · 422 |
| `GET /api/caja/turnos?desde=&hasta=` | AE todos, CJ los suyos | 200 con los turnos y su resumen | 422 |
| `GET /api/caja/turnos/:id` | AE, CJ dueño | 200 con el turno y sus movimientos | 404 |

## Reserva en mostrador y clientes

| Ruta | Quién | Éxito | Errores |
|---|---|---|---|
| `GET /api/clientes-mostrador?dni=` | CJ, AE | 200 con el cliente o `null` | 422 DNI inválido |
| `POST /api/clientes-mostrador` | CJ, AE | 201 con el cliente (cuerpo `{ dni, nombre, celular, correo? }`) | 409 DNI ya registrado · 422 |
| `POST /api/reservas/mostrador` | CJ, AE | 201 con la reserva pagada (cuerpo `{ id, canchaId, inicio, turnos, clienteId, medio, recibido?, operacion? }`); repetir con el mismo `id` devuelve la misma | 409 sin turno · 409 turno ocupado · 422 recibido menor al total o fuera del horario |

## Gestión de reservas (amplía la 006)

| Ruta | Quién | Éxito | Errores |
|---|---|---|---|
| `POST /api/reservas/:id/cancelar` | CL dueño, CJ, AE | 200 con `{ reserva, devolucion }` | 409 estado que no se cancela |
| `POST /api/reservas/:id/reprogramar` | CL dueño, CJ, AE | 200 con la reserva (cuerpo `{ canchaId, inicio, medio? }`; el personal cobra la diferencia en su turno con `medio`) | 409 fuera de plazo, ocupado o sin turno · 422 |
| `POST /api/reservas/:id/inasistencia` | CJ, AE | 200 con la reserva `no_se_presento` | 409 no está pagada o faltan minutos |
| `GET /api/devoluciones?estado=pendiente` | CJ, AE | 200 con las devoluciones y su reserva | — |
| `POST /api/devoluciones/:id/hecha` | CJ, AE | 200 (cuerpo `{ medio, operacion? }`) | 409 ya hecha o sin turno (efectivo) |

## Comprobantes

| Ruta | Quién | Éxito | Errores |
|---|---|---|---|
| `POST /api/comprobantes` | CJ, AE | 201 con el comprobante (cuerpo `{ ventaId? , reservaId?, documento?: { tipo, numero, nombre } }`); si el cobro ya tiene uno, lo devuelve | 404 · 422 DNI o RUC inválido |
| `GET /api/comprobantes/:numero` | CJ, AE | 200 con el comprobante y los datos del complejo | 404 |
| `POST /api/comprobantes/:numero/enviar` | CJ, AE | 204 (cuerpo `{ correo }`) | 404 · 422 |

## Productos e inventario

| Ruta | Quién | Éxito | Errores |
|---|---|---|---|
| `GET /api/productos?categoria=&buscar=` | AE todos, CJ activos | 200 con los productos, su stock y si está bajo | — |
| `GET /api/productos/codigo/:codigo` | CJ, AE | 200 con el producto activo | 404 |
| `POST /api/productos` | AE | 201 con el producto | 409 código repetido · 422 |
| `PUT /api/productos/:id` | AE | 200 | 404 · 409 código repetido · 422 |
| `PUT /api/productos/:id/estado` | AE | 204 (cuerpo `{ activo }`) | 404 |
| `PUT /api/productos/:id/foto` | AE | 200 con la URL (imagen en el cuerpo) | 404 · 413 · 415 |
| `GET /api/inventario?categoria=` | AE | 200 con productos, agotados, valor por producto y total | — |
| `POST /api/productos/:id/movimientos` | AE | 201 con el stock nuevo (cuerpo `{ tipo: "entrada" \| "ajuste", cantidad, motivo }`) | 404 · 409 dejaría stock negativo · 422 |
| `GET /api/productos/:id/movimientos` | AE | 200 con el historial, del más reciente al más antiguo | 404 |

## Ventas

| Ruta | Quién | Éxito | Errores |
|---|---|---|---|
| `POST /api/ventas` | CJ, AE | 201 con la venta (cuerpo `{ id, lineas: [{ productoId, cantidad }], medio, recibido?, operacion? }`); repetir con el mismo `id` devuelve la misma | 409 sin turno · 409 sin stock (con lo que queda) · 422 recibido menor al total o producto inactivo |
| `GET /api/ventas?turno=` | AE, CJ dueño del turno | 200 con las ventas | — |
| `POST /api/ventas/:id/anular` | AE | 200 con la venta anulada (cuerpo `{ motivo }`) | 404 · 409 ya anulada o turno cerrado |
