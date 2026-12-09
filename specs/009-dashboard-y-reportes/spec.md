# Feature Specification: Dashboard y reportes

**Feature Branch**: `009-dashboard-y-reportes`

**Created**: 2026-12-09

**Status**: Draft

**Input**: User description: "009 Dashboard y reportes (Admin de empresa): dashboard en vivo del día, reportes de ingresos y ocupación con filtros, exportación a CSV y para imprimir, auditoría de la empresa y clientes frecuentes. Todo solo lectura, solo para el admin, rápido aun con muchos datos."

**Requisitos que cubre**: RF-REP-01, RF-REP-02, RF-REP-03, RF-REP-04, RF-REP-06 y RF-REP-07 de `requisitos-funcionales.md`. RF-REP-05 (cierres de caja) ya está hecho en la 007 y solo se enlaza.

**Fuera de alcance**: campana de notificaciones, correos y push (RF-NOT-03, 06, 07), chatbot (RF-IA; irá como botón flotante de robot abajo a la derecha, no en el menú), cuenta del cliente (RF-CLI) y panel global (RF-AG-06 a 10).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Dashboard del día en vivo (Priority: P1)

El admin entra al panel y ve de un vistazo cómo va su complejo hoy: la ocupación de cada cancha (horas reservadas sobre horas abiertas), lo que ingresó hoy separado en reservas, tienda, eventos y cochera, cuántos pagos esperan verificación, los productos con stock bajo, los próximos eventos y quién del personal tiene su turno de caja abierto. Cada número cambia solo cuando alguien reserva, cobra, vende o cierra su turno, sin recargar.

**Why this priority**: Es la primera pantalla del admin y hoy dice "Próximamente"; con ella el admin controla el día sin abrir cada módulo.

**Independent Test**: Con 2 canchas abiertas de 08:00 a 22:00, una reserva pagada de 2 horas (S/ 100) en la cancha 1 y una venta de S/ 10 en efectivo, abrir el dashboard y ver la cancha 1 al 14 %, ingresos de hoy S/ 100 de reservas y S/ 10 de tienda; vender otro producto desde caja y ver subir el total sin recargar.

**Acceptance Scenarios**:

1. **Given** canchas con horario de hoy y reservas activas, **When** el admin abre el dashboard, **Then** ve por cada cancha las horas reservadas, las horas abiertas y el porcentaje; una cancha cerrada hoy dice "Cerrada".
2. **Given** cobros de hoy en reservas, tienda, eventos y cochera, y una devolución hecha hoy, **When** abre el dashboard, **Then** ve el ingreso de cada origen, el total y el total por medio (efectivo, Yape, Plin), con la devolución restada.
3. **Given** pagos esperando verificación, productos bajo su stock mínimo, eventos de los próximos 7 días y turnos de caja abiertos, **When** abre el dashboard, **Then** ve cada lista con su cantidad y un enlace a la pantalla donde se atiende.
4. **Given** el dashboard abierto, **When** un cajero vende, confirma un pago o cierra su turno, **Then** el dashboard se actualiza en menos de 1 segundo sin recargar.
5. **Given** un cajero, un garitero o un cliente, **When** intenta abrir el dashboard o sus datos, **Then** no puede.

---

### User Story 2 - Reportes de ingresos y ocupación con filtros y exportación (Priority: P1)

El admin abre "Reportes", elige un rango de fechas (por defecto los últimos 30 días) y ve: ingresos agrupados por día, semana o mes con su total; un mapa de calor de ocupación por día de la semana y hora; las canchas más reservadas y los productos más vendidos. Puede filtrar por cancha, medio de pago y personal que cobró. Cada reporte se descarga en CSV y se abre en una vista limpia para imprimir o guardar como PDF.

**Why this priority**: Es lo que el admin usa para decidir precios, horarios y compras; sin exportar no puede llevarlo a su contador.

**Independent Test**: Con datos de dos semanas, elegir ese rango agrupado por semana, ver dos barras cuya suma es igual al total; filtrar por Yape y ver solo lo cobrado en Yape; descargar el CSV y comprobar que sus filas suman lo mismo.

**Acceptance Scenarios**:

1. **Given** cobros en varios días, **When** el admin elige un rango y agrupa por día, semana o mes, **Then** ve un gráfico con el ingreso de cada periodo (también los periodos sin ingresos, en cero) y el total del rango, que es igual a la suma de las barras.
2. **Given** reservas en distintas horas, **When** abre el mapa de calor, **Then** ve para cada día de la semana y cada hora abierta el porcentaje de ocupación, con colores de menos a más y el valor exacto al pasar o tocar la celda.
3. **Given** el rango elegido, **When** mira los rankings, **Then** ve las canchas ordenadas por horas reservadas y los productos ordenados por unidades vendidas, con su monto.
4. **Given** filtros de cancha, medio de pago y personal, **When** los aplica, **Then** todos los reportes que dependen de ese filtro muestran solo esos datos y se indica qué filtros están activos.
5. **Given** un reporte en pantalla, **When** descarga el CSV, **Then** obtiene un archivo con las mismas cifras, fechas en hora de Lima y montos en soles con 2 decimales, que se abre bien en Excel.
6. **Given** un reporte en pantalla, **When** elige imprimir, **Then** ve una página con el nombre del complejo, el rango, los filtros y las tablas, sin menú ni botones.
7. **Given** un rango sin datos, **When** abre los reportes, **Then** ve un mensaje claro en lugar de gráficos vacíos.
8. **Given** un rango mayor a 366 días o con el inicio después del fin, **When** lo elige, **Then** se le pide corregirlo.

---

### User Story 3 - Clientes frecuentes (Priority: P2)

El admin abre "Clientes" y ve la lista de sus clientes con número de reservas pagadas, gasto total, última visita e inasistencias, ordenable por cada columna y con búsqueda por nombre, DNI o correo. Sirve para premiar a los fieles y detectar a quien suele faltar.

**Why this priority**: Aporta valor comercial, pero el día a día funciona sin ella.

**Independent Test**: Con un cliente de 3 reservas pagadas (S/ 150) y una inasistencia, y otro de 1 reserva, ver al primero arriba al ordenar por reservas, con S/ 150, su última fecha y 1 inasistencia.

**Acceptance Scenarios**:

1. **Given** clientes con reservas en el complejo, **When** el admin abre "Clientes", **Then** ve por cada uno: nombre, contacto, reservas pagadas, gasto total, última visita e inasistencias, solo de esta empresa.
2. **Given** la lista, **When** ordena por una columna o busca por nombre, DNI o correo, **Then** la lista cambia en consecuencia y se pagina si son muchos.
3. **Given** la lista, **When** descarga el CSV, **Then** obtiene las mismas columnas.

---

### User Story 4 - Auditoría de la empresa (Priority: P2)

El admin abre "Auditoría" y ve quién hizo cada acción importante y cuándo: confirmar o rechazar pagos, anular ventas, cancelar reservas y eventos, cambiar precios y tarifas, ajustar stock, abrir y cerrar turnos, cambios de personal y de configuración. Filtra por fechas, persona y tipo de acción y ve el detalle de cada registro.

**Why this priority**: Da control y confianza sobre el personal, pero los datos ya se guardan desde las features anteriores; aquí solo se muestran.

**Independent Test**: Con un pago rechazado por el cajero Carlos y un cambio de tarifa del admin, filtrar por Carlos y ver solo el rechazo con su fecha, hora y motivo.

**Acceptance Scenarios**:

1. **Given** acciones registradas, **When** el admin abre "Auditoría", **Then** las ve de la más reciente a la más antigua con fecha y hora de Lima, persona, acción en palabras claras y el registro afectado.
2. **Given** filtros de fechas, persona y tipo de acción, **When** los aplica, **Then** solo ve los registros que cumplen todos.
3. **Given** un registro, **When** lo abre, **Then** ve el detalle (por ejemplo, el precio antes y después, o el motivo), sin datos sensibles como contraseñas.
4. **Given** miles de registros, **When** navega, **Then** la lista carga por páginas sin volverse lenta.
5. **Given** cualquier rol que no sea admin, **When** intenta ver la auditoría, **Then** no puede; nadie puede editar ni borrar registros.

---

### Edge Cases

- Una reserva cancelada con devolución: el cobro cuenta el día que se cobró y la devolución resta el día que se devolvió.
- Un cobro hecho a las 23:59 y otro a las 00:01 caen en días distintos según la hora de Lima, no la del servidor.
- Un evento que ocupa canchas todo el día cuenta como ocupación en el mapa de calor y en el dashboard.
- Una cancha desactivada o eliminada sigue apareciendo en los reportes de fechas pasadas con su nombre.
- Un día feriado o bloqueado no tiene horas abiertas: no suma a la ocupación ni divide entre cero.
- Una venta anulada no cuenta como ingreso ni como producto vendido.
- Un cliente sin DNI ni celular aparece igual, con los datos que tenga.
- Dos empresas nunca ven datos de la otra, ni en pantalla ni en los CSV.
- Un CSV con nombres que tienen comas, comillas o tildes se abre bien en Excel.
- Muchos admins de muchas empresas mirando reportes a la vez no deben hacer lentas las reservas ni la caja.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El sistema MUST mostrar al admin un dashboard de hoy (hora de Lima) con: ocupación por cancha, ingresos por origen (reservas, tienda, eventos, cochera) y por medio de pago, pagos por verificar, productos bajo stock mínimo, eventos de los próximos 7 días y turnos de caja abiertos con su responsable.
- **FR-002**: El dashboard MUST actualizarse solo cuando cambian reservas, pagos, ventas, eventos, cochera o turnos de caja de esa empresa, sin recargar la página.
- **FR-003**: El sistema MUST calcular los ingresos como dinero cobrado y confirmado, en la fecha del cobro, menos las devoluciones hechas, en la fecha de la devolución; las ventas anuladas y los pagos rechazados no cuentan.
- **FR-004**: El sistema MUST calcular la ocupación como horas reservadas (reservas activas y días de evento) sobre horas abiertas según el horario, feriados y bloqueos de cada cancha.
- **FR-005**: El sistema MUST mostrar ingresos por día, semana o mes en un rango de fechas elegido (máximo 366 días, por defecto los últimos 30), incluyendo los periodos en cero.
- **FR-006**: El sistema MUST mostrar un mapa de calor de ocupación por día de la semana y hora, y los rankings de canchas más reservadas y productos más vendidos del rango.
- **FR-007**: Los reportes MUST poder filtrarse por cancha, medio de pago y personal que cobró, mostrando los filtros activos; un filtro que no aplica a un reporte no lo cambia.
- **FR-008**: Cada reporte, la lista de clientes y la auditoría MUST poder descargarse en CSV compatible con Excel (UTF-8, hora de Lima, montos con 2 decimales) con las mismas cifras de la pantalla.
- **FR-009**: Cada reporte MUST tener una vista para imprimir o guardar como PDF con el nombre del complejo, rango y filtros, sin menús ni botones.
- **FR-010**: El sistema MUST listar los clientes de la empresa con reservas pagadas, gasto total, última visita e inasistencias, ordenable, con búsqueda por nombre, DNI o correo y paginada.
- **FR-011**: El sistema MUST listar la auditoría de la empresa con fecha, persona, acción en palabras claras, registro afectado y detalle, filtrable por fechas, persona y tipo de acción, paginada y de solo lectura.
- **FR-012**: Solo el admin de la empresa MUST poder ver el dashboard, los reportes, los clientes y la auditoría; cada empresa ve solo sus datos.
- **FR-013**: Ninguna pantalla de esta feature MUST modificar datos.
- **FR-014**: El menú del admin MUST llevar a Dashboard, Reportes, Clientes, Cierres de caja y Auditoría sin opciones "Próximamente" en esta sección.
- **FR-015**: Las consultas de reportes MUST rechazar rangos inválidos (inicio después del fin o más de 366 días) con un mensaje claro.

### Key Entities

- **Resumen del día**: foto del día de una empresa: ocupación por cancha, ingresos por origen y medio, y las listas de pendientes. Se arma de datos que ya existen.
- **Reporte de ingresos**: serie de periodos (día, semana o mes) con su monto, más el total, para un rango y filtros.
- **Mapa de ocupación**: celdas de día de la semana × hora con su porcentaje.
- **Ranking**: canchas con horas y monto, o productos con unidades y monto, en un rango.
- **Cliente frecuente**: cliente con sus reservas pagadas, gasto, última visita e inasistencias en esta empresa.
- **Registro de auditoría**: acción ya guardada por las features anteriores (quién, qué, cuándo, sobre qué y detalle).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: El admin ve el dashboard completo en menos de 2 segundos en un celular con 4G.
- **SC-002**: Un cambio hecho por un cajero aparece en el dashboard del admin en menos de 1 segundo (p95).
- **SC-003**: Un reporte de 366 días de una empresa con 50 000 reservas y 100 000 ventas responde en menos de 1 segundo (p95).
- **SC-004**: El total de cada reporte coincide al céntimo con la suma de sus filas, con el CSV y con lo cobrado en los turnos de caja del mismo rango.
- **SC-005**: Con la carga de RNF-CAR-01 (2 000 usuarios) y 50 admins mirando reportes a la vez, las reservas y la caja siguen dentro de sus tiempos (p95 ≤ 300 ms en lecturas y ≤ 800 ms en escrituras) con menos de 1 % de errores.
- **SC-006**: Cada rol que no es admin recibe "sin permiso" en el 100 % de las rutas de esta feature, y ninguna empresa ve datos de otra.
- **SC-007**: El admin encuentra quién hizo un cambio concreto en menos de 30 segundos usando los filtros de auditoría.

## Assumptions

- Los cobros, devoluciones, ventas, reservas, eventos, cochera, turnos y auditoría ya se guardan desde las features 005 a 008; esta feature solo los lee.
- La semana va de lunes a domingo y todas las fechas se calculan en hora de Lima.
- "Stock bajo" es stock menor o igual al stock mínimo que el admin fijó en cada producto (007).
- "Inasistencia" es la marca que caja ya registra en la reserva (007).
- "Última visita" es la fecha de la última reserva pagada cuyo turno ya pasó.
- El PDF se obtiene con la opción "Guardar como PDF" del navegador desde la vista para imprimir; no se genera en el servidor.
- El dashboard reemplaza la página de inicio actual del admin en `/panel`.
- El rendimiento con muchos datos se logra sin copiar los datos a otro sistema; si hiciera falta, se decide en el plan.
