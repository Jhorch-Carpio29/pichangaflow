# Research: Eventos y cochera

## 1 · Los días de un evento se protegen con la misma regla de las reservas (principio V)

- **Decision**: Al aprobar un evento (o registrarlo desde el panel) se inserta, en la misma transacción, una `reserva` con `origen = 'evento'`, `estado = 'pagada'`, `monto = 0`, `evento_id` y `usuario_id` nulo por cada cancha del evento, con rango `[primer día 00:00, día siguiente al último 00:00)` de Lima. El "complejo completo" inserta una por cada cancha activa. El `EXCLUDE reserva_sin_cruces` de la 006 impide el cruce con cualquier reserva activa o con otro evento; si choca, la transacción se revierte y responde `horario_ocupado` (409).
- **Rationale**: Una sola defensa para reservas y eventos (lo que ya dice `base-de-datos.md`, regla 1). Dos aprobaciones a la vez: solo una inserta (SC-002). Las pantallas de disponibilidad ya leen las reservas activas: solo hace falta pintar morado las de origen evento. Al cancelar o vencer el evento, sus reservas pasan a `cancelada` y el horario se libera.
- **Alternatives considered**: Un estado nuevo `apartada` (obliga a rehacer el `EXCLUDE`); una tabla aparte de días bloqueados (dos reglas que pueden no coincidir).

## 2 · Choques visibles antes de aprobar

- **Decision**: `GET /api/eventos/:id` devuelve los choques: reservas activas (separada, por verificar, pagada) de las canchas del evento en sus días, otros eventos aprobados o confirmados, feriados cerrados y bloqueos. Aprobar vuelve a revisar dentro de la transacción; feriados y bloqueos se comprueban en código y las reservas con el `EXCLUDE`.
- **Rationale**: El admin ve qué reprogramar o cancelar con las acciones de la agenda que ya existen (007).

## 3 · Tarifas por día

- **Decision**: Columna nueva `cancha.tarifa_dia` (céntimos, nula = no se alquila por día) y `politica.tarifa_complejo_dia` (nula = no se alquila el complejo completo). Se editan en "Horarios y tarifas" (canchas) y "Políticas" (complejo). Total = Σ por día de las tarifas de los espacios elegidos; si es complejo completo, la tarifa del complejo por día.
- **Ajuste**: `evento.total` puede diferir de `evento.total_calculado`; cambiarlo exige `motivo_ajuste` y queda en auditoría.

## 4 · Estados, adelanto y vencimiento

- **Decision**: Estados de `requisitos-funcionales.md`. El adelanto = `ceil(total × adelantoEventoPct / 100)` fijado al aprobar en `evento.adelanto`; `vence_en = aprobado_en + plazoAdelantoDias`. La tarea programada de cada minuto (la de la 006) cancela los APROBADOS vencidos sin adelanto completo y pasa a FINALIZADO los CONFIRMADOS cuyo último día terminó, con aviso en vivo y correo.
- **Pagos**: tabla `pago_evento`; cada cobro inserta su `movimiento_caja` tipo `evento` en el turno de quien cobra, en la misma transacción, con `for update` sobre el evento para que dos cobros a la vez nunca pasen el saldo. Idempotente con `id` generado en el navegador (como las ventas).
- **Cancelación**: si faltan más de `cancelacionHoras` para el primer día se devuelve todo lo pagado; si no, lo pagado por encima del adelanto. El admin puede marcar "devolver todo". La devolución usa la tabla `devolucion` (gana `evento_id`, `reserva_id` pasa a opcional) y se marca hecha en caja como en la 007.

## 5 · Entradas de concierto

- **Decision**: Código aleatorio de 16 caracteres en base32 Crockford (80 bits) con `crypto.getRandomValues`, guardado tal cual con índice único. El QR contiene solo el código. Generar es una transacción que bloquea el evento y comprueba que la suma de tipos no pasa el aforo.
- **Rationale**: Imposible de adivinar y se puede volver a descargar. `base-de-datos.md` hablaba de guardar un hash; guardar el código evita un secreto nuevo y permite volver a descargar, y la tabla ya está protegida por RLS. Se actualiza el documento.
- **Descarga**: en el navegador, sin servidor: un CSV (código, tipo, concierto) y una página para imprimir o guardar como PDF con un QR por entrada, hecho con la librería `qrcode` cargada solo en esa pantalla.

## 6 · Una entrada, un solo uso

- **Decision**: `update entrada set estado = 'usada', usada_por = $u, usada_en = now() where codigo = $c and estado = 'valida' returning …`. Si no actualiza, se lee la entrada para dar el motivo (no existe, anulada, ya usada con hora, otro evento u otra fecha). Cada intento queda en `registro_ingreso`.
- **Rationale**: Atómico en PostgreSQL: de 20 validaciones simultáneas solo una cambia la fila (SC-003).
- **Escáner**: el componente de cámara de la tienda (007) con el formato `qr_code` (`BarcodeDetector` o `@zxing/browser`).

## 7 · Cochera

- **Decision**: Tabla `cochera` de una fila (espacios, tarifa por hora, horas gratis) y `estadia_cochera`. Índice único parcial `unique (placa) where salida is null`; el ingreso bloquea la fila de `cochera` (`for update`) y cuenta las estadías abiertas para no pasar los espacios. Monto = `max(0, ceil(minutos / 60) − horas gratis) × tarifa`; las horas gratis aplican si el ingreso se asoció a una reserva pagada de hoy.
- **Cobro**: la salida con monto > 0 inserta un `movimiento_caja` tipo `cochera` en el turno abierto de quien registra la salida. El garitero puede abrir y cerrar su propio turno de caja (las rutas de turno aceptan al garitero) pero no vende ni cobra reservas.

## 8 · En vivo

- **Decision**: Avisos nuevos sin datos personales: `{ tipo: "eventos" }` (solicitud, aprobación, rechazo, pago, cancelación, vencimiento), `{ tipo: "aforo", eventoId }` (entradas generadas, anuladas o usadas) y `{ tipo: "cochera" }`. Aprobar, cancelar o vencer un evento también envía el aviso de disponibilidad de la 006 para pintar o liberar los días.
