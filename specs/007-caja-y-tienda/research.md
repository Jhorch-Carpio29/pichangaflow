# Research: Caja y tienda

## 1 · El dinero sale de los movimientos (principio V)

- **Decision**: Todo lo que mueve dinero en un turno es una fila de `movimiento_caja` (cobro de reserva, diferencia de reprogramación, venta, ingreso, egreso, devolución y anulación), **solo inserción**, con signo: entradas positivas y salidas negativas. Lo esperado al cerrar es `inicial + suma de movimientos` por medio de pago.
- **Rationale**: Una sola fuente para el cierre: cuadra al céntimo (SC-004) y nada se borra. Anular una venta no la edita en caja: inserta un movimiento `anulacion` con el monto negativo.
- **Alternatives considered**: Recalcular desde reservas y ventas (varias fuentes que pueden no coincidir); columnas acumuladas en el turno (se desincronizan).

## 2 · Un turno abierto por persona

- **Decision**: Índice único parcial `unique (usuario_id) where estado = 'abierto'`. Todo cobro busca el turno abierto de quien cobra en la **misma transacción** que el cobro; si no hay, responde `sin_turno` (409).
- **Rationale**: Imposible tener dos turnos abiertos aunque se haga doble clic; el cierre bloquea la fila del turno (`for update`) para que ningún cobro entre después de calcular lo esperado.

## 3 · Stock nunca negativo, aun con dos cajas

- **Decision**: La venta descuenta cada línea con `update producto set stock = stock - $n where id = $id and activo and stock >= $n`. Si una línea no actualiza fila, toda la transacción se revierte y responde `sin_stock` con lo que queda. Además `check (stock >= 0)`.
- **Rationale**: Atómico en PostgreSQL, sin candados extra ni Redis (SC-003). La cantidad y el precio se leen de la base al cobrar; el precio del carrito en el navegador es solo una vista.

## 4 · Cobros idempotentes

- **Decision**: El navegador genera el `id` (UUID) de la venta o de la reserva en mostrador al abrir el cobro. El back inserta con ese id; si ya existe, devuelve lo ya registrado sin cobrar otra vez.
- **Rationale**: Repetir el clic o reintentar tras un corte no duplica dinero ni stock (FR-022).

## 5 · Reserva en mostrador

- **Decision**: Reutiliza `elegirTurnosSeguidos`, el candado por cancha (`pg_advisory_xact_lock`) y el `EXCLUDE` de la 006. Nace `pagada` con `origen = 'mostrador'`, un `pago` confirmado (verificado por quien cobra) y su movimiento de caja, todo en una transacción. No aplican la anticipación mínima ni el tope de separaciones del cliente en línea.
- **Cliente de mostrador**: Tabla `cliente_mostrador` en la base de la empresa (DNI único, nombre, celular, correo opcional). La reserva guarda `cliente_mostrador_id` y la copia de nombre y celular, como en la 006; `usuario_id` y `cliente_correo` pasan a ser opcionales.

## 6 · Comprobante interno

- **Decision**: Tabla `comprobante` con número de una secuencia de la base de la empresa (correlativo por complejo; puede saltar un número si un cobro falla, lo que se acepta en un comprobante interno). Guarda una copia fija del detalle, del cliente y del total.
- **Imprimir**: página `/panel/turno/comprobantes/<número>` con estilos de impresión (ticket de 80 mm y A4) y `window.print()`.
- **Correo**: el puerto de correo actual (Resend) con la marca del complejo.
- **WhatsApp**: enlace `wa.me` al celular del cliente con el resumen escrito (sin adjuntos).
- **Rationale**: Sin PDF ni servicios nuevos (principio VII). La leyenda "Comprobante interno, no válido para SUNAT" va siempre.

## 7 · Escanear códigos de barras

- **Decision**: Lector USB: se comporta como teclado; el campo de código está enfocado y al recibir Enter busca el producto. Cámara: la API `BarcodeDetector` del navegador cuando existe (Chrome y Android); si no (Safari), se carga bajo demanda `@zxing/browser`.
- **Rationale**: Funciona en todos los celulares sin pesar en la carga inicial de la tienda; la librería solo se descarga al abrir la cámara.
- **Alternatives considered**: Solo `BarcodeDetector` (no funciona en iPhone); un escáner de pago (innecesario).

## 8 · Personal que cancela, reprograma e inasistencia

- **Decision**: Las rutas de cancelar y reprogramar de la 006 aceptan también a cajero y admin, con las mismas reglas de plazo y devolución; el personal puede cancelar fuera de plazo (sin devolución) y cobra la diferencia de una reprogramación en su turno. La inasistencia es un estado nuevo `no_se_presento`, permitido desde 15 minutos después del inicio de una reserva pagada; no ocupa el horario (ya pasó) y no genera devolución.
- **Devoluciones**: se marcan `hecha` con medio, quién, cuándo y turno; si fue en efectivo, inserta un movimiento negativo en el turno de quien la hace.

## 9 · En vivo

- **Decision**: Se suman dos avisos sin datos personales: `{ tipo: "stock" }` (venta, entrada, ajuste, anulación o cambio de producto) y `{ tipo: "caja" }` (apertura, cierre, movimientos y devoluciones). Las reservas en mostrador, cancelaciones, reprogramaciones e inasistencias usan `avisarCambio` de la 006.
- **Rationale**: La misma sala por empresa; cada pantalla vuelve a pedir lo suyo con su sesión.

## 10 · Fotos de productos

- **Decision**: Igual que las fotos de canchas (005): se validan y reducen en el navegador, van a R2 público de la empresa en `productos/` y se sirven por `/api/archivos/*`.
