# Base de datos

Diseño general, sin código: qué bases hay, qué guarda cada una y qué reglas cumplen. Las tablas exactas y las migraciones las define cada feature en su `data-model.md` (`/speckit-plan`) y viven en `db/migrations/`.

![Modelo de datos](diagramas/modelo-datos.svg)

## Dónde vive cada dato

| Lugar | Qué guarda | Dura |
|---|---|---|
| **Neon: base de control** (`pf_control`) | Usuarios, empresas, membresías, planes y auditoría global | Permanente |
| **Neon: base de cada empresa** (`pf_<subdominio>`) | Todo lo que opera el complejo: canchas, reservas, eventos, pagos, caja, tienda, cochera | Permanente |
| **Upstash Redis** | Bloqueos de horario, disponibilidad del día, sesiones revocadas, intentos fallidos | De 1 s a 30 días, siempre con vencimiento |
| **Workers KV** | Configuración, tarifas y feriados ya calculados por empresa | Hasta que cambian (≈ 60 s en propagarse) |
| **R2** | Capturas de pago, logos, fotos y copias diarias de las bases | Capturas: 1 año · copias: 30 días |
| **Vectorize** | Más adelante, si el conocimiento crece: fragmentos por empresa. Hoy las fichas (≤ 30) van completas al chatbot (011) | Hasta que el admin los cambia |

Redis y KV son solo caché: si se borran, todo se reconstruye desde Neon.

## Base de control

| Entidad | Qué representa | Datos principales |
|---|---|---|
| Usuario | Toda persona con cuenta: Admin Global, personal y clientes | Correo único, hash de contraseña, nombre, DNI, celular, correo verificado, estado, si es Admin Global, fecha de eliminación |
| Empresa | Un complejo deportivo cliente del SaaS | Nombre, RUC, subdominio único, estado (activa o suspendida), plan, nombre de su base, clave del logo en R2, color de marca y hasta cuándo está pagada (012) |
| Membresía | Qué rol tiene un usuario en una empresa | Usuario, empresa, rol (Admin de empresa, Cajero o Garitero), estado y ficha opcional del trabajador: celular, fecha de nacimiento, sexo, dirección y ubigeo (013) |
| Plan | Lo que incluye cada suscripción | Nombre único, precio mensual, máximo de canchas y de personal activo (los módulos por plan quedan para después) |
| Pago de suscripción | Pago hecho fuera del sistema y registrado a mano (012) | Empresa, monto, meses, medio, nota, desde, hasta, registrado por, fecha |
| Aviso de suscripción | Vencimientos ya avisados por correo, para no repetir el aviso de 7 días (012) | Empresa, fecha de vencimiento |
| Actividad diaria | Reservas creadas y ventas de tienda por empresa y día, para el panel global sin abrir la base de cada empresa (012) | Empresa, fecha, reservas, ventas |
| Sesión | Ingreso activo de un usuario | Hash del token, usuario, vencimiento |
| Intento de ingreso | Intentos fallidos, para bloquear ataques | Correo, IP, fecha |
| Token de acceso | Enlaces de un solo uso: confirmar correo, invitación, recuperar contraseña, cambiar el correo | Usuario, tipo, hash del token, dato (el correo nuevo), vence, usado |
| Complejo del cliente | Complejos donde un cliente reservó o que marcó como favoritos: el historial solo consulta esos, nunca todas las bases (010) | Usuario, empresa, primera reserva, favorito y cuándo |
| Versión de migración | Qué migración tiene aplicada cada base de empresa | Empresa, versión, fecha |
| Auditoría global | Acciones del Admin Global y accesos | Usuario, acción, antes y después, IP, fecha |
| Uso del chatbot | Mensajes al chatbot por día: una fila por persona (cuenta o huella de la conexión) y una `*` por complejo, para el límite de 30 y el tope de 300 (011) | Empresa, quién, fecha, mensajes |
| Conocimiento global | Preguntas frecuentes de la plataforma para el chatbot de todos los complejos, máximo 30 (012) | Título, texto |
| Uso del chatbot global | Mensajes del robot del panel global por persona y día, límite de 30 (012) | Quién, fecha, mensajes |
| Feriado nacional | Feriados del Perú, comunes a todas las empresas (se cargan solos desde Nager.Date) | Fecha, nombre |

Un cliente tiene **una sola cuenta** (Usuario) para todos los complejos. El personal es Usuario con Membresía en su empresa.

Al **eliminar su cuenta** (Ley 29733), el cliente sin reservas ni eventos pendientes queda como "Cliente eliminado": en cada complejo sus reservas, eventos y comprobantes pierden nombre, correo, celular y documento (los montos siguen para los reportes) y se borran sus avisos; en la base de control su correo pasa a `eliminado-<id>@pichangaflow.invalid`, sin contraseña, DNI ni celular, y se borran sus sesiones, enlaces y complejos.

## Base de cada empresa

**Configuración**

| Entidad | Qué representa | Datos principales |
|---|---|---|
| Complejo | Perfil público (una fila) | Descripción, dirección y coordenadas, teléfono, WhatsApp, horario de atención, servicios, duración del turno |
| Foto del complejo | Fotos del perfil público | Clave en R2, orden |
| Cancha | Cada cancha | Nombre, deporte, superficie, techada, capacidad, posición y giro en el plano, estado, precio de feriado |
| Foto de cancha | Fotos de cada cancha | Cancha, clave en R2, orden |
| Horario de operación | Cuándo abre cada día | Día de la semana, si abre, apertura, cierre |
| Tarifa | Precio por franja | Cancha, días, hora desde y hasta, precio en céntimos |
| Día especial | Decisión de la empresa sobre un día | Fecha, tipo (feriado cerrado o cierre propio), motivo |
| Bloqueo | Horario no reservable | Cancha (o todo el complejo), rango de fecha y hora, motivo |
| Política | Reglas de la empresa (una fila) | Tiempo de separación, aviso de pago, anticipación mínima y máxima, plazo de cancelación, adelanto y plazo de eventos |
| Medio de pago | Yape, Plin o Culqi | Tipo, clave del QR en R2, número, titular, activo |
| Auditoría | Cambios hechos en la empresa | Usuario, acción, antes y después, fecha (solo inserción) |

**Reservas y pagos**

| Entidad | Qué representa | Datos principales |
|---|---|---|
| Cliente de mostrador | Persona que reserva o compra en caja sin cuenta en línea | DNI (único en la empresa), nombre, celular, correo opcional |
| Reserva | Uno o varios turnos seguidos en una cancha | Cancha, cliente (usuario en línea o cliente de mostrador, y copia de nombre, correo y celular), rango de fecha y hora, turnos, estado (`separada`, `por_verificar`, `pagada`, `vencida`, `cancelada`, `no_se_presento`), vencimiento de la separación, monto en céntimos, motivo, reprogramada desde, diferencia por cobrar, origen (web, mostrador o evento), inicio ya recordado (para no repetir el recordatorio de 2 h) |
| Pago | Cada pago de una reserva o de un evento | Reserva o evento, medio (Yape, Plin, efectivo, Culqi), monto, ruta de la captura en R2, número de operación, estado, verificado por y cuándo |
| Devolución | Dinero por devolver o devuelto | Reserva o evento, monto, estado (pendiente o hecha), motivo, medio, quién la hizo, cuándo y en qué turno |
| Historial de la reserva | Cada cambio de estado | Reserva, estado anterior y nuevo, usuario (o el sistema), motivo, fecha (solo inserción) |

**Eventos y conciertos**

| Entidad | Qué representa | Datos principales |
|---|---|---|
| Tarifa por día | Precio del alquiler por día | De cada cancha (nula si no se alquila por día) y del complejo completo (en la política) |
| Evento | Alquiler por uno o varios días | Tipo (campeonato, concierto, corporativo, celebración, otro), cliente, fechas, canchas o complejo completo, asistentes, aforo, total calculado y ajustado (con motivo), adelanto, pagado, vencimiento del adelanto, estado, aprobado por |
| Pago de evento | Cada cobro del adelanto o del saldo (solo inserción) | Evento, turno de caja, medio, monto, recibido, número de operación, quién |
| Tipo de entrada | Solo conciertos | Evento, nombre (General, VIP), cantidad (la suma no pasa el aforo del concierto) |
| Entrada | Solo conciertos: una por persona | Tipo de entrada, código aleatorio de 16 caracteres (80 bits, único; se guarda tal cual para volver a descargarlo), estado (válida, usada o anulada), quién la usó o anuló y cuándo |
| Registro de ingreso | Cada escaneo en la puerta del concierto | Entrada, garitero, fecha y hora, resultado |

**Caja y tienda**

| Entidad | Qué representa | Datos principales |
|---|---|---|
| Turno de caja | Apertura y cierre de un cajero (uno abierto por persona) | Cajero, apertura, cierre, monto inicial, esperado y contado por medio de pago, diferencia |
| Movimiento de caja | Todo lo que mueve dinero en un turno: cobro de reserva, diferencia, venta, pago de evento, cochera, ingreso, egreso, devolución y anulación (solo inserción) | Turno, tipo, medio, monto con signo (+ entra, − sale), motivo, reserva, venta, evento, estadía o devolución |
| Producto y Categoría | Lo que se vende en la tienda (gaseosas, aguas, cervezas, galletas…) | Nombre, categoría, código único, precio, costo, foto, stock, stock mínimo, activo |
| Movimiento de inventario | Entradas, ventas y ajustes | Producto, cantidad (+/−), motivo, quién |
| Venta y Detalle de venta | Un carrito cobrado en la tienda | Turno, cliente opcional, reserva opcional, productos, cantidades, total, medio de pago, estado (anulada o no) |
| Comprobante | Comprobante interno (no SUNAT) | Número correlativo de una secuencia de la empresa, DNI o RUC, nombre o razón social, detalle fijo, total, venta, reserva o evento |

**Cochera, avisos y auditoría**

| Entidad | Qué representa | Datos principales |
|---|---|---|
| Cochera | Configuración (una fila) | Espacios, tarifa por hora, horas gratis con reserva, activa |
| Estadía en cochera | Un vehículo dentro del complejo (una abierta por placa) | Placa, tipo, ingreso, salida, quién, minutos, monto, medio, turno de caja, reserva asociada |
| Aviso | Avisos de la campana (010), se borran a los 90 días | Persona o rol destino (`caja` o `admin`, uno de los dos), tipo, texto, enlace, fecha |
| Lectura de aviso y marca | Quién leyó cada aviso de rol, y hasta qué fecha marcó "todo leído" cada persona | Aviso, usuario, fecha; usuario, leído hasta |
| Conocimiento | Fichas del complejo para el chatbot (011), máximo 30 | Título (≤ 100), texto (≤ 1 500), fechas |
| Auditoría | Cambios de dinero, precios y permisos (confirmar o rechazar pagos, cancelar o reprogramar reservas, cobros, anulaciones, tarifas, políticas, caja, eventos, cochera) | Usuario, acción, antes y después, fecha |

## Reglas que cumplen todas las tablas

1. **Ninguna reserva cruzada.** Una restricción `EXCLUDE` sobre cancha y rango de horario impide dos reservas solapadas mientras estén en HOLD, PENDIENTE o PAGADO. Al aprobar un evento se crea una reserva de origen "evento" por cada cancha y rango, así la misma regla lo protege. Es la última defensa contra la sobreventa (principio V).
2. **Dinero en céntimos.** Montos enteros en soles (PEN); nunca decimales flotantes.
3. **Fechas en UTC.** Se guardan con zona horaria y se muestran en hora de Lima.
4. **Identificadores UUID v7.** Son únicos entre empresas y se ordenan por fecha de creación.
5. **Segunda barrera por empresa.** Cada tabla de empresa lleva el id de la empresa y una política RLS que solo deja ver las filas de la empresa de la conexión.
6. **Sin borrar historia.** Catálogos (canchas, productos, personal) se desactivan, no se borran. Reservas, pagos y ventas solo cambian de estado. La auditoría solo admite inserciones.
7. **Estados controlados.** Los estados de reserva, pago y evento solo cambian según las tablas de [requisitos-funcionales.md](requisitos-funcionales.md#estados-de-una-reserva).
8. **Datos personales mínimos.** El DNI se guarda una vez por persona y se muestra enmascarado a quien no lo necesita (RNF-PRI-02).
9. **Stock nunca negativo.** La venta descuenta el stock en una sola operación que falla si no alcanza (RF-POS-05).
10. **Entrada de un solo uso.** Pasar una entrada a "usada" es una sola operación: si dos equipos la escanean a la vez, solo uno la acepta (RF-GAR-02).
11. **Reportes por fecha.** Los reportes (009) solo leen y suman en la base con índices por fecha (migración 7: movimientos de caja, pagos confirmados, ventas, auditoría y reservas por inicio). Un ingreso es un movimiento de caja (sin los ajustes manuales del turno) o un pago en línea confirmado; las devoluciones restan el día que se hacen.

## Lecturas, escrituras y réplica

| Tipo de consulta | Va a |
|---|---|
| Crear o cambiar reservas, eventos, pagos, ventas, stock, caja | Primario |
| Validar una entrada de concierto y consultar el stock al vender | Primario |
| Precio final y estado de un pago antes de cobrar o confirmar | Primario |
| Mapa y calendario de disponibilidad | Redis (1–2 s) → primario si no está |
| Dashboards, reportes, historial, exportaciones | Réplica (en desarrollo, el primario) |

## Migraciones y copias

- `db/migrations/control/` para la base de control y `db/migrations/tenant/` para las bases de empresa. Las mismas migraciones se aplican a todas las empresas con un solo comando y queda registrada la versión de cada base (RNF-MT-03).
- Al crear una empresa, un Workflow crea su base, aplica todas las migraciones, carga sus datos iniciales y registra la versión (RF-AG-01).
- Cada día GitHub Actions saca una copia de cada base y la guarda en R2 por 30 días (RNF-DIS-05). Neon además permite volver a un punto anterior dentro de la ventana de su plan.
- `db/seeds/` tiene los datos de ejemplo: una empresa demo con canchas, tarifas, personal y reservas para desarrollo y pruebas.
