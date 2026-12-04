# Contrato: API de configuración del complejo

Se suma a [la API de la 003](../../003-personal-y-roles/contracts/api.md). Los errores siguen el formato `{ codigo, mensaje }`. Todas las rutas van en la dirección del complejo.

**Permisos**: AE = Admin de empresa · CJ = Cajero · GA = Garitero · Público = sin sesión.

## Marca y perfil

| Ruta | Quién | Éxito | Errores |
|---|---|---|---|
| `GET /api/empresa-actual` | Público | 200: suma `logoUrl` y `colorMarca` | — |
| `GET /api/complejo/perfil` | AE | 200 con el perfil | 403 |
| `PUT /api/complejo/perfil` | AE | 200 | 422 datos inválidos |
| `PUT /api/complejo/marca` | AE | 200 con `{ colorMarca, ajustado }` | 422 |
| `PUT /api/complejo/logo` | AE | 200 con `{ logoUrl }` (imagen en el cuerpo) | 413 pesada · 415 tipo |
| `DELETE /api/complejo/logo` | AE | 204 | — |
| `POST /api/complejo/fotos` | AE | 201 con `{ id, url }` | 409 ya hay 8 · 413 · 415 |
| `PUT /api/complejo/fotos/orden` | AE | 200 con `{ ids }` | 422 |
| `DELETE /api/complejo/fotos/:id` | AE | 204 | 404 |

## Canchas y plano

| Ruta | Quién | Éxito | Errores |
|---|---|---|---|
| `GET /api/canchas` | AE, CJ, GA | 200 con la lista | 403 |
| `POST /api/canchas` | AE | 201 | 409 nombre repetido o límite del plan |
| `PUT /api/canchas/:id` | AE | 200 | 404 · 409 |
| `POST /api/canchas/:id/estado` | AE | 200 con `{ estado }` | 404 |
| `PUT /api/canchas/plano` | AE | 200 con `[{ id, x, y, giro }]` | 422 |
| `POST /api/canchas/:id/fotos` | AE | 201 con `{ id, url }` | 409 ya hay 4 · 413 · 415 |
| `DELETE /api/canchas/:id/fotos/:foto` | AE | 204 | 404 |

## Horario y tarifas

El horario vive en `/api/horario` y no en `/api/complejo/*`, porque todo el personal lo consulta y `/api/complejo/*` es solo del Admin de empresa. Las horas van como `"HH:MM"`; una franja puede terminar en `"24:00"`. Los precios van en céntimos.

| Ruta | Quién | Éxito | Errores |
|---|---|---|---|
| `GET /api/horario` | AE, CJ, GA | 200 con `{ duracionTurno, dias[] }` | — |
| `PUT /api/horario` | AE | 204 | 422 |
| `GET /api/canchas/:id/tarifas` | AE, CJ, GA | 200 con `{ tarifas[], precioFeriado }` | 404 |
| `PUT /api/canchas/:id/tarifas` | AE | 200 | 422 con las franjas que se cruzan |
| `POST /api/canchas/:id/tarifas/copiar` | AE | 200 con `{ destinos[] }` | 404 |
| `GET /api/turnos?fecha=AAAA-MM-DD&cancha=` | AE, CJ, GA | 200 con la lista de turnos | 422 |

## Feriados, cierres y bloqueos

| Ruta | Quién | Éxito | Errores |
|---|---|---|---|
| `GET /api/calendario?anio=` | AE, CJ, GA | 200 con `{ anio, feriados[], cierres[] }`; si faltan los feriados del año actual o del siguiente, los carga en ese momento | 422 |
| `PUT /api/feriados/:fecha` | AE | 204 (cuerpo `{ abre }`) | 404 si no es feriado |
| `POST /api/cierres` | AE | 201 (cuerpo `{ fecha, motivo }`) | 409 ya existe · 422 en el pasado |
| `DELETE /api/cierres/:fecha` | AE | 204 | 404 |
| `GET /api/bloqueos?desde=&hasta=` | AE, CJ, GA | 200 con los bloqueos que tocan el rango (fechas con su desfase) | 422 |
| `POST /api/bloqueos` | AE | 201 con el bloqueo (cuerpo `{ canchaId \| null, inicio, fin, motivo }`) | 422 rango inválido o pasado · 404 cancha |
| `DELETE /api/bloqueos/:id` | AE | 204 | 404 |

## Políticas y medios de pago

| Ruta | Quién | Éxito | Errores |
|---|---|---|---|
| `GET /api/complejo/politicas` | AE | 200 | — |
| `PUT /api/complejo/politicas` | AE | 204 | 422 |
| `GET /api/medios-pago` | AE | 200 con Yape, Plin y Culqi | — |
| `PUT /api/medios-pago/:tipo` | AE | 204 (cuerpo `{ numero, titular, activo }`) | 422 · 409 activar sin QR, número o titular, o la tarjeta antes de la demo |
| `PUT /api/medios-pago/:tipo/qr` | AE | 200 con `{ qrUrl }` (imagen en el cuerpo) | 413 · 415 |

## Público

| Ruta | Quién | Éxito |
|---|---|---|
| `GET /api/publico/complejo` | Público | 200 con perfil, fotos, servicios, horario, canchas activas y en mantenimiento con su plano y su precio desde. Sin políticas, personal ni medios de pago |
| `GET /api/archivos/*` | Público | 200 con la imagen y caché de un año · 404 |

## Tareas programadas

| Tarea | Cuándo | Qué hace |
|---|---|---|
| Cargar feriados | Cada día, 06:00 de Lima | Pide a Nager.Date el año actual y el siguiente si faltan |
