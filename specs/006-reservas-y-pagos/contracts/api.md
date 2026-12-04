# Contrato: API de reservas y pagos

Se suma a [la API de la 005](../../005-configuracion-complejo/contracts/api.md). Errores con `{ codigo, mensaje }`. Todas las rutas van en la dirección del complejo.

**Permisos**: CL = Cliente con sesión · CJ = Cajero · AE = Admin de empresa · Público = sin sesión.

## Disponibilidad y tiempo real

| Ruta | Quién | Éxito | Errores |
|---|---|---|---|
| `GET /api/publico/disponibilidad?fecha=` | Público | 200 con los turnos del día (estados `disponible`, `en_proceso`, `reservado`, `bloqueado`, `mantenimiento`, `sin_precio`) y si se pueden separar | 422 |
| `GET /api/en-vivo` | Público | 101: WebSocket de la sala de la empresa; solo envía avisos sin datos personales | 426 sin WebSocket |

## Reservas del cliente

| Ruta | Quién | Éxito | Errores |
|---|---|---|---|
| `POST /api/reservas` | CL | 201 con la reserva separada (cuerpo `{ canchaId, inicio, turnos }`) | 409 turno ocupado · 409 límite de separaciones · 403 correo sin confirmar · 422 fuera de anticipación o sin precio |
| `GET /api/reservas/mias` | CL | 200 con sus reservas del complejo, próximas primero; cada una con `acciones` (cancelar, devolución, reprogramar, plazo) | — |
| `GET /api/reservas/:id` | CL dueño, CJ, AE | 200 con la reserva; al dueño de una separada le suma los medios de pago activos (QR, número, titular) | 404 |
| `PUT /api/reservas/:id/captura?medio=&operacion=` | CL dueño | 200; la reserva pasa a `por_verificar` (imagen en el cuerpo) | 409 venció o ya no está separada · 413 · 415 |
| `GET /api/reservas/:id/captura` | CL dueño, CJ, AE | 200 con la imagen, `private, no-store` | 404 |
| `POST /api/reservas/:id/cancelar` | CL dueño | 200 con `{ reserva, devolucion: monto \| null }` | 409 estado que no se cancela o turno ya empezado |
| `POST /api/reservas/:id/reprogramar` | CL dueño | 200 con la reserva (cuerpo `{ canchaId, inicio }`) | 409 fuera de plazo, ya reprogramada u ocupado · 422 |

## Verificación de pagos

| Ruta | Quién | Éxito | Errores |
|---|---|---|---|
| `GET /api/pagos/por-verificar` | CJ, AE | 200 con la lista, del más antiguo al más reciente, con minutos transcurridos y si supera el aviso | — |
| `POST /api/pagos/:reservaId/confirmar` | CJ, AE | 200; la reserva queda `pagada` (repetir no duplica) | 409 ya decidida · 404 |
| `POST /api/pagos/:reservaId/rechazar` | CJ, AE | 200; la reserva queda `cancelada` (cuerpo `{ motivo }`) | 409 · 404 · 422 sin motivo |
| `GET /api/agenda?fecha=` | CJ, GA, AE | 200 con las reservas activas del día y su cliente | 422 |

## Tareas programadas

| Tarea | Cuándo | Qué hace |
|---|---|---|
| Vencer separaciones | Cada minuto | Pasa a `vencida` las separaciones sin captura, libera el horario y avisa en vivo |
| Cargar feriados | Cada día, 06:00 de Lima | Igual que en la 005 |
