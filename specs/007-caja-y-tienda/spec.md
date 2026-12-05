# Feature Specification: Caja y tienda

**Feature Branch**: `007-caja-y-tienda`

**Created**: 2026-12-04

**Status**: Draft

**Input**: User description: "007 Caja y tienda: el cajero abre y cierra su turno de caja, cobra reservas en mostrador y ventas de la tienda en efectivo, Yape o Plin, emite un comprobante interno y registra ingresos, egresos, devoluciones e inasistencias; el admin maneja los productos y el inventario; todo se ve en vivo y el dinero cuadra."

**Requisitos que cubre**: RF-CAJ-01, RF-CAJ-04, RF-CAJ-05, RF-CAJ-06, RF-CAJ-07, RF-CAJ-08, RF-CAJ-09, RF-PAG-07 (devolución hecha), RF-POS-01 a RF-POS-09, RF-NOT-01 (ventas y stock), RF-NOT-05 (WhatsApp del cajero al cliente) y el principio V de la constitución.

**Fuera de alcance**: adelanto del 50 % (RF-CAJ-10), carga de productos por CSV (RF-POS-10), conteo físico (RF-POS-11), asociar una venta a una reserva (RF-POS-12), alquiler de implementos (RF-POS-13), dashboard del admin (va con dashboards), consulta del DNI a RENIEC (va con servicios externos: aquí el DNI se escribe), comprobante electrónico SUNAT y pago con tarjeta (Culqi).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Turno de caja (Priority: P1)

El cajero empieza su jornada abriendo un turno de caja con el efectivo que tiene al inicio. Mientras su turno está abierto puede cobrar; sin turno no. Durante el día anota ingresos y egresos con motivo (por ejemplo, compra de hielo). Al terminar, cierra el turno: el sistema le muestra lo esperado por cada medio de pago, él ingresa lo que contó y queda registrada la diferencia.

**Why this priority**: Todo cobro en el complejo pasa por un turno de caja; sin él no se puede cuadrar el dinero.

**Independent Test**: Abrir un turno con S/ 100, registrar un egreso de S/ 20, cerrar contando S/ 75 y ver una diferencia de −S/ 5.

**Acceptance Scenarios**:

1. **Given** un cajero sin turno abierto, **When** intenta cobrar, **Then** se le pide abrir su turno primero.
2. **Given** un cajero, **When** abre su turno con un monto inicial, **Then** queda abierto a su nombre con la fecha y hora de Lima.
3. **Given** un turno abierto, **When** registra un ingreso o egreso con motivo, **Then** se suma o resta del efectivo esperado.
4. **Given** un turno abierto, **When** lo cierra, **Then** ve lo esperado en efectivo, Yape y Plin, ingresa lo contado y queda guardada la diferencia por medio.
5. **Given** un turno cerrado, **When** alguien intenta cobrar o registrar movimientos en él, **Then** no puede.
6. **Given** el admin, **When** abre "Turnos de caja", **Then** ve los turnos abiertos y cerrados de todos los cajeros con su resumen y su diferencia.

---

### User Story 2 - Reserva en mostrador con comprobante (Priority: P1)

Un jugador llega al complejo o llama. El cajero lo busca por DNI; si no está, lo registra solo con DNI, nombre y celular. Elige la cancha y la hora en el mapa del día, cobra en efectivo (el sistema calcula el vuelto), Yape o Plin, y la reserva queda pagada al instante para todos. Emite un comprobante interno que puede imprimir o enviar por correo o WhatsApp.

**Why this priority**: Gran parte de las reservas de un grass se hacen en persona o por teléfono.

**Independent Test**: Con el turno abierto, reservar un turno libre para un cliente nuevo pagando S/ 100 en efectivo por S/ 90, ver vuelto S/ 10, la reserva pagada en el mapa y el comprobante.

**Acceptance Scenarios**:

1. **Given** un DNI ya registrado en el complejo, **When** el cajero lo busca, **Then** aparecen su nombre y celular.
2. **Given** un DNI nuevo, **When** el cajero ingresa nombre y celular, **Then** el cliente queda registrado en el complejo sin necesidad de cuenta.
3. **Given** un turno libre, **When** el cajero lo cobra, **Then** la reserva nace pagada, el turno se pone rojo en todas las pantallas y queda en el turno de caja del cajero con su medio de pago.
4. **Given** un pago en efectivo, **When** el cajero escribe el monto recibido, **Then** ve el vuelto; si es menor al total no puede cobrar.
5. **Given** dos cajeros (o un cliente en línea) que toman el mismo turno a la vez, **When** confirman, **Then** solo uno lo consigue y el otro ve un mensaje claro.
6. **Given** un cobro hecho, **When** el cajero pide el comprobante, **Then** ve un comprobante numerado con los datos del complejo, del cliente (DNI o RUC si lo da), el detalle y el total, con la leyenda "Comprobante interno, no válido para SUNAT", y puede imprimirlo, enviarlo por correo o compartirlo por WhatsApp.
7. **Given** una reserva en mostrador, **When** se cobra, **Then** no aplican la anticipación mínima ni el tope de reservas separadas del cliente en línea, pero sí el horario, los bloqueos y que el turno esté libre.

---

### User Story 3 - Productos e inventario (Priority: P1)

El admin registra los productos que vende el complejo (gaseosas, aguas, rehidratantes, cervezas, galletas, snacks) con nombre, categoría, código único, precio de venta, costo, foto opcional, stock inicial y stock mínimo. Los edita o desactiva. Ve el inventario con la cantidad de cada producto, su mínimo, los agotados y el valor total, filtrado por categoría. Registra entradas de mercadería y ajustes con motivo, y ve el historial de movimientos de cada producto.

**Why this priority**: Sin productos no hay tienda, y sin control de stock el complejo pierde dinero.

**Independent Test**: Crear "Agua 625 ml" con stock 24 y mínimo 6, registrar una entrada de 12, un ajuste de −1 por rotura y ver stock 35 con su historial.

**Acceptance Scenarios**:

1. **Given** el admin, **When** registra un producto con un código que ya existe en el complejo, **Then** no puede y ve el motivo.
2. **Given** un producto, **When** el admin lo desactiva, **Then** deja de aparecer en la tienda pero conserva su historial.
3. **Given** el inventario, **When** el admin filtra por categoría, **Then** ve solo esos productos con su stock, mínimo y valor (stock × costo), y el total.
4. **Given** un producto, **When** el admin registra una entrada o un ajuste con motivo, **Then** el stock cambia y el movimiento aparece en su historial con quién y cuándo.
5. **Given** un ajuste que dejaría el stock negativo, **When** se intenta guardar, **Then** no se permite.
6. **Given** un cajero, **When** intenta crear o editar productos, **Then** no puede.

---

### User Story 4 - Tienda con carrito (Priority: P1)

El cajero abre la "Tienda" y arma un carrito: escanea el código de barras con la cámara del celular o con un lector USB, busca por nombre o digita el código. Cambia cantidades, quita productos y ve el total. Cobra dentro de su turno en efectivo (con vuelto), Yape o Plin. La venta descuenta el stock y puede emitir el comprobante interno.

**Why this priority**: Es la segunda fuente de ingresos del complejo.

**Independent Test**: Escanear dos aguas y buscar una galleta, cobrar en efectivo y ver el stock descontado y la venta en el turno.

**Acceptance Scenarios**:

1. **Given** un código escaneado o digitado que existe, **When** se lee, **Then** el producto se agrega al carrito (o suma 1 si ya estaba).
2. **Given** un código que no existe o un producto desactivado, **When** se lee, **Then** se avisa sin agregar nada.
3. **Given** un carrito, **When** el cajero pide más unidades que el stock, **Then** no puede y ve cuántas quedan.
4. **Given** dos cajas que venden la última unidad a la vez, **When** cobran, **Then** solo una venta se completa y la otra ve que ya no hay stock.
5. **Given** un carrito válido, **When** el cajero cobra, **Then** la venta queda en su turno con su medio de pago, el stock baja y las demás cajas ven el stock nuevo sin recargar.
6. **Given** una venta, **When** el cajero pide el comprobante, **Then** recibe el mismo comprobante interno de la US2 con el detalle de productos.
7. **Given** un producto con stock en o bajo su mínimo, **When** el cajero o el admin abren la tienda o el inventario, **Then** lo ven marcado como stock bajo.

---

### User Story 5 - El personal gestiona reservas (Priority: P2)

El cajero y el admin cancelan o reprograman cualquier reserva del complejo según la política (por ejemplo, cuando el cliente llama). Ven las devoluciones pendientes y las marcan como hechas indicando el medio; si fue en efectivo, sale de su turno de caja. Pasados 15 minutos del inicio de una reserva pagada sin que el cliente llegue, la marcan como inasistencia.

**Why this priority**: Cierra los casos que el cliente no puede resolver solo y deja el dinero cuadrado.

**Independent Test**: Cancelar una reserva pagada dentro del plazo desde la agenda, marcar su devolución en efectivo como hecha y verla restada del efectivo esperado del turno.

**Acceptance Scenarios**:

1. **Given** una reserva pagada dentro del plazo, **When** el cajero la cancela, **Then** se libera el turno para todos y queda una devolución pendiente.
2. **Given** una reserva pagada fuera del plazo, **When** el cajero la cancela, **Then** se cancela sin devolución y se le avisa antes de confirmar.
3. **Given** una reserva pagada, **When** el cajero la reprograma a otro turno libre, **Then** cambia de horario; si cuesta más, cobra la diferencia en su turno; si cuesta menos, no se devuelve.
4. **Given** una devolución pendiente, **When** el cajero la marca hecha en efectivo, Yape o Plin, **Then** queda registrada con quién y cuándo y, si fue en efectivo, resta del efectivo esperado de su turno.
5. **Given** una reserva pagada cuyo inicio pasó hace 15 minutos o más, **When** el cajero marca la inasistencia, **Then** la reserva queda como "no se presentó", sin devolución; antes de los 15 minutos no puede.
6. **Given** el cliente de una reserva, **When** el cajero pulsa WhatsApp, **Then** se abre un mensaje ya escrito al cliente.

---

### User Story 6 - Anular ventas y stock en vivo (Priority: P2)

Solo el admin puede anular una venta (por ejemplo, un error del cajero): el stock vuelve, la venta deja de contar en el turno y queda en la auditoría con el motivo. Las ventas, entradas y ajustes llegan en vivo a las demás cajas y al inventario, y el aviso de stock bajo aparece apenas el stock baja del mínimo.

**Why this priority**: Corrige errores sin descuadrar el dinero ni el stock.

**Independent Test**: Vender 2 aguas, anular la venta como admin con motivo y ver el stock y el efectivo esperado como antes.

**Acceptance Scenarios**:

1. **Given** una venta de un turno abierto, **When** el admin la anula con motivo, **Then** el stock vuelve, la venta sale de lo esperado del turno y queda en la auditoría.
2. **Given** un cajero, **When** intenta anular una venta, **Then** no puede.
3. **Given** una venta de un turno ya cerrado, **When** el admin intenta anularla, **Then** no puede y se le explica que registre un ajuste.
4. **Given** dos cajas abiertas, **When** una vende, **Then** la otra ve el stock nuevo en menos de 1 segundo.
5. **Given** una venta que deja un producto en o bajo su mínimo, **When** termina, **Then** el aviso de stock bajo aparece en la tienda y en el inventario sin recargar.

### Edge Cases

- Un cajero intenta abrir un segundo turno con uno ya abierto: no puede; primero cierra el que tiene.
- El cajero cierra la pestaña con el turno abierto: el turno sigue abierto y lo retoma al volver.
- Un turno queda abierto de un día para otro: sigue abierto; el admin lo ve resaltado si lleva más de 16 horas.
- El cliente da un RUC en vez de DNI para el comprobante: se acepta RUC de 11 dígitos con su razón social.
- DNI con letras o con menos de 8 dígitos: se rechaza con un mensaje claro.
- El cliente de mostrador luego crea su cuenta en línea con el mismo DNI y correo: sus reservas de mostrador no se mezclan con la cuenta en esta feature (se unen más adelante).
- Un pago con Yape o Plin en mostrador: el cajero lo ve en su celular y anota el número de operación si quiere; no se sube captura.
- Repetir el clic en "Cobrar" por un corte de red: la venta o la reserva no se duplica.
- Un producto se desactiva mientras está en un carrito: al cobrar se avisa y se quita.
- El precio de un producto cambia mientras está en un carrito: se cobra el precio vigente al cobrar y el carrito lo muestra actualizado.
- Un cobro en efectivo exacto: vuelto S/ 0.00.
- Se cancela una reserva de mostrador pagada en efectivo dentro del plazo: queda la devolución pendiente igual que las reservas en línea.

## Requirements *(mandatory)*

### Functional Requirements

**Turno de caja**

- **FR-001**: El cajero y el admin MUST poder abrir un turno de caja propio con un monto inicial en efectivo; cada persona tiene como máximo un turno abierto.
- **FR-002**: Ningún cobro (reserva en mostrador, diferencia de reprogramación o venta) MUST registrarse sin un turno abierto de quien cobra.
- **FR-003**: Con el turno abierto MUST poder registrarse ingresos y egresos de efectivo con monto y motivo.
- **FR-004**: Al cerrar, el sistema MUST calcular lo esperado por medio: efectivo = inicial + cobros en efectivo + ingresos − egresos − devoluciones en efectivo; Yape y Plin = suma de sus cobros. El cajero ingresa lo contado por medio y se guarda la diferencia. Un turno cerrado no se reabre ni se modifica.
- **FR-005**: El admin MUST ver todos los turnos de caja (abiertos y cerrados) con su resumen y diferencia; el cajero ve solo los suyos.

**Reserva en mostrador**

- **FR-006**: El cajero MUST poder buscar a un cliente del complejo por DNI y, si no existe, registrarlo con DNI, nombre y celular, sin cuenta en línea.
- **FR-007**: El cajero MUST poder elegir uno o varios turnos seguidos libres en el mapa del día y cobrarlos; la reserva nace pagada, queda en su turno de caja y aplica la misma regla de nunca cruzar dos reservas activas.
- **FR-008**: En efectivo el sistema MUST pedir el monto recibido y mostrar el vuelto; en Yape o Plin MUST permitir un número de operación opcional.

**Comprobante interno**

- **FR-009**: Cada cobro MUST poder emitir un comprobante interno con número correlativo por complejo, datos del complejo, cliente (DNI o RUC opcionales), detalle, medio de pago, total, fecha y hora de Lima, quién cobró y la leyenda "Comprobante interno, no válido para SUNAT".
- **FR-010**: El comprobante MUST poder imprimirse, enviarse por correo (si el cliente lo da) o compartirse por WhatsApp con el mensaje escrito.

**Gestión de reservas por el personal**

- **FR-011**: El cajero y el admin MUST poder cancelar o reprogramar cualquier reserva del complejo con las reglas de plazo y devolución de la política; la diferencia a favor del complejo se cobra en el turno.
- **FR-012**: El cajero y el admin MUST ver las devoluciones pendientes y marcarlas como hechas con medio y quién; las de efectivo restan del turno de quien las hace.
- **FR-013**: El cajero y el admin MUST poder marcar como inasistencia una reserva pagada desde 15 minutos después de su inicio; no genera devolución.

**Productos e inventario**

- **FR-014**: El admin MUST poder registrar, editar y desactivar productos con nombre, categoría, código único en el complejo, precio de venta, costo, foto opcional, stock inicial y stock mínimo.
- **FR-015**: El admin MUST ver el inventario con stock, mínimo, agotados y valor (stock × costo), con total y filtro por categoría.
- **FR-016**: El admin MUST poder registrar entradas de mercadería y ajustes (positivos o negativos) con motivo; el stock nunca queda negativo y cada movimiento queda en el historial del producto con quién y cuándo.

**Tienda**

- **FR-017**: El cajero y el admin MUST poder armar un carrito agregando productos activos por código escaneado (cámara o lector USB), por nombre o por código digitado, cambiar cantidades, quitar productos y ver el total.
- **FR-018**: El cobro de una venta MUST hacerse dentro del turno en efectivo (con vuelto), Yape o Plin, descontar el stock y nunca vender más de lo que hay, aun con dos cajas cobrando a la vez.
- **FR-019**: El sistema MUST marcar como stock bajo los productos en o bajo su mínimo, en la tienda y en el inventario.
- **FR-020**: Solo el admin MUST poder anular una venta de un turno abierto, con motivo; el stock vuelve y la venta sale de lo esperado del turno.

**En vivo, dinero y auditoría**

- **FR-021**: Las reservas en mostrador, cancelaciones, reprogramaciones e inasistencias MUST llegar en vivo a las pantallas de la empresa como en la 006; las ventas, entradas, ajustes y anulaciones MUST actualizar el stock de las demás cajas y del inventario en menos de 1 segundo.
- **FR-022**: Cada operación de dinero o stock (apertura, cobro, ingreso, egreso, devolución, venta, anulación, entrada, ajuste y cierre) MUST quedar en la auditoría con usuario y hora de Lima, y repetir una confirmación no MUST duplicarla.
- **FR-023**: El garitero y el cliente MUST NOT acceder a la caja, la tienda ni el inventario.

### Key Entities

- **Turno de caja**: quién, monto inicial, apertura, cierre, esperado y contado por medio, diferencia, estado (abierto o cerrado).
- **Movimiento de caja**: turno, tipo (cobro de reserva, venta, ingreso, egreso, devolución), medio, monto, motivo, referencia.
- **Cliente de mostrador**: DNI, nombre, celular, correo opcional, dentro del complejo.
- **Comprobante**: número correlativo, cobro al que pertenece, cliente (DNI o RUC y nombre), detalle, total, medio y fecha.
- **Producto**: nombre, categoría, código, precio, costo, foto, stock, mínimo, activo.
- **Movimiento de inventario**: producto, tipo (stock inicial, entrada, ajuste, venta, anulación), cantidad, motivo, quién y cuándo.
- **Venta**: turno, cajero, líneas (producto, cantidad, precio), total, medio, estado (cobrada o anulada) y motivo de anulación.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un cajero registra una reserva en mostrador para un cliente nuevo y cobra en menos de 1 minuto.
- **SC-002**: Un cajero cobra una venta de 3 productos escaneados en menos de 30 segundos.
- **SC-003**: En una prueba de 20 cobros simultáneos sobre la última unidad de un producto, exactamente 1 se completa y el stock nunca queda negativo.
- **SC-004**: En el 100 % de los turnos cerrados, lo esperado coincide con la suma de sus movimientos al céntimo.
- **SC-005**: Una venta o cambio de stock se ve en las demás cajas en menos de 1 segundo en el 95 % de los casos.
- **SC-006**: En la prueba "cada rol contra cada ruta", 0 accesos indebidos a caja, tienda o inventario.
- **SC-007**: Todas las pantallas nuevas pasan la revisión de accesibilidad en computadora y celular.

## Assumptions

- Cada cajero tiene su propio turno; varias cajas pueden estar abiertas a la vez. El admin también puede abrir un turno si cobra.
- Los clientes de mostrador viven dentro del complejo (no son cuentas en línea); unirlos con una cuenta llega más adelante.
- El DNI se escribe a mano; la consulta a RENIEC llega con servicios externos.
- Las categorías de producto son una lista fija y editable más adelante: bebidas, snacks, golosinas, cervezas y otros.
- El escaneo con cámara usa la del celular o la computadora; el lector USB funciona como un teclado que escribe el código y pulsa Enter.
- El comprobante interno no reemplaza la boleta o factura electrónica; la integración con SUNAT no está en el alcance.
- Una venta anulada después de cerrar su turno se corrige con un ajuste de inventario y un ingreso o egreso en el turno actual.
- El turno de caja usa la hora de Lima; un turno puede cruzar la medianoche.
- Los montos se manejan en céntimos de sol; el vuelto se calcula exacto.
