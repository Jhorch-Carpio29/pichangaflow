# Contrato: API de eventos y cochera

Se suma a [la API de la 007](../../007-caja-y-tienda/contracts/api.md). Errores con `{ codigo, mensaje }`. Todas las rutas van en la dirección del complejo y piden sesión.

**Permisos**: CL = Cliente · CJ = Cajero · GA = Garitero · AE = Admin de empresa.

## Tarifas por día

| Ruta | Quién | Éxito | Errores |
|---|---|---|---|
| `GET /api/eventos/tarifas` | Público | 200 con las canchas que se alquilan por día y su tarifa, y la del complejo completo | — |
| `PUT /api/canchas/:id/tarifa-dia` | AE | 204 (cuerpo `{ tarifaDia: number \| null }`) | 404 · 422 |
| `PUT /api/eventos/tarifa-complejo` | AE | 204 (cuerpo `{ tarifaDia: number \| null }`) | 422 |

## Eventos

| Ruta | Quién | Éxito | Errores |
|---|---|---|---|
| `POST /api/eventos/solicitudes` | CL | 201 con el evento `solicitado` (cuerpo `{ tipo, primerDia, ultimoDia, canchas: id[] \| "complejo", asistentes, aforo?, contacto: { nombre, celular }, comentario? }`) | 422 días pasados, espacio sin tarifa o aforo en otro tipo |
| `POST /api/eventos` | AE | 201 con el evento `aprobado` (mismo cuerpo más `{ clienteId? , clienteMostradorId?, total?, motivoAjuste? }`) | 409 choques (con la lista) · 422 |
| `GET /api/eventos?estado=&mes=` | AE, CJ | 200 con los eventos, su total, pagado y saldo | 422 |
| `GET /api/eventos/:id` | AE, CJ | 200 con el evento, pagos, choques y, si es concierto, su aforo | 404 |
| `PUT /api/eventos/:id/total` | AE | 200 (cuerpo `{ total, motivo }`) | 404 · 409 ya pagado de más o estado final · 422 |
| `POST /api/eventos/:id/aprobar` | AE | 200 con el evento `aprobado`, adelanto y plazo | 404 · 409 choques (con la lista) o estado |
| `POST /api/eventos/:id/rechazar` | AE | 200 (cuerpo `{ motivo }`) | 404 · 409 estado · 422 |
| `POST /api/eventos/:id/pagos` | CJ, AE | 201 con el pago y el evento (cuerpo `{ id, monto, medio, recibido?, operacion? }`); repetir con el mismo `id` devuelve el mismo | 404 · 409 sin turno, estado o monto mayor al saldo · 422 |
| `POST /api/eventos/:id/cancelar` | AE | 200 con `{ evento, devolucion }` (cuerpo `{ motivo, devolverTodo? }`) | 404 · 409 estado · 422 |
| `GET /api/mis-eventos` | CL | 200 con sus eventos: estado, tipo, fechas, espacios, total, pagado y saldo | — |

`POST /api/comprobantes` acepta también `{ pagoEventoId }`. `GET /api/disponibilidad` (006) marca los turnos de un evento con `estado: "evento"`.

## Entradas de concierto

| Ruta | Quién | Éxito | Errores |
|---|---|---|---|
| `POST /api/eventos/:id/entradas` | AE | 201 con los tipos y cantidades (cuerpo `{ tipos: [{ nombre, cantidad }] }`; suma a los ya generados) | 404 · 409 no es concierto, no está confirmado o pasa el aforo · 422 |
| `GET /api/eventos/:id/entradas` | AE | 200 con las entradas (código, tipo, estado) para descargar | 404 · 409 no es concierto |
| `POST /api/entradas/:id/anular` | AE | 200 (cuerpo `{ motivo }`) | 404 · 409 ya usada o anulada · 422 |
| `GET /api/eventos/:id/aforo` | AE, GA | 200 con generadas, usadas, anuladas y disponibles por tipo | 404 |
| `GET /api/puerta` | GA, AE | 200 con el concierto de hoy (o `null`) y su aforo | — |
| `POST /api/puerta/validar` | GA, AE | 200 con `{ resultado: "valida" \| "no_existe" \| "otro_evento" \| "otra_fecha" \| "usada" \| "anulada", tipo?, evento?, usadaEn? }` (cuerpo `{ codigo }`) | 422 |

## Reservas de hoy

`GET /api/agenda` (006) ya acepta al garitero; gana `?buscar=` (DNI o nombre). El garitero no ve acciones ni montos.

## Cochera

| Ruta | Quién | Éxito | Errores |
|---|---|---|---|
| `GET /api/cochera` | GA, AE | 200 con la configuración, libres y vehículos adentro | — |
| `PUT /api/cochera` | AE | 200 (cuerpo `{ espacios, tarifaHora, horasGratis, activa }`) | 409 menos espacios que ocupados · 422 |
| `POST /api/cochera/ingresos` | GA, AE | 201 con la estadía (cuerpo `{ id, placa, tipo, reservaId? }`); repetir con el mismo `id` devuelve la misma | 409 llena, placa adentro o inactiva · 422 |
| `GET /api/cochera/estadias/:id/salida` | GA, AE | 200 con minutos y monto a cobrar | 404 · 409 ya salió |
| `POST /api/cochera/estadias/:id/salida` | GA, AE | 200 con la estadía cerrada (cuerpo `{ medio?, recibido?, operacion? }`) | 404 · 409 ya salió o sin turno (monto > 0) · 422 |

## Turno de caja (amplía la 007)

`GET/POST /api/caja/turno`, `/api/caja/turno/movimientos` y `/api/caja/turno/cerrar` aceptan también al garitero (solo su turno). El garitero sigue con 403 en ventas, mostrador, productos e inventario.
