import { sql } from "drizzle-orm";
import { bigint, boolean, customType, date, integer, jsonb, numeric, pgTable, primaryKey, text, time, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * Tablas de la base de cada empresa (`pf_<subdominio>`). La columna `empresa_id` se llena sola
 * con la empresa de la conexión, por eso no se escribe al insertar.
 */

/** Rango de fecha y hora de PostgreSQL, guardado como texto `[inicio,fin)`. */
const rangoHorario = customType<{ data: string }>({
  dataType: () => "tstzrange",
});

export const complejo = pgTable("complejo", {
  id: uuid("id").primaryKey().defaultRandom(),
  empresaId: uuid("empresa_id").notNull(),
  nombre: text("nombre").notNull(),
  descripcion: text("descripcion"),
  direccion: text("direccion"),
  latitud: numeric("latitud", { mode: "number" }),
  longitud: numeric("longitud", { mode: "number" }),
  telefono: text("telefono"),
  whatsapp: text("whatsapp"),
  horarioAtencion: text("horario_atencion"),
  servicios: text("servicios").array().notNull(),
  duracionTurno: integer("duracion_turno").notNull(),
});

export const fotoComplejo = pgTable("foto_complejo", {
  id: uuid("id").primaryKey().defaultRandom(),
  clave: text("clave").notNull(),
  orden: integer("orden").notNull(),
});

export const cancha = pgTable("cancha", {
  id: uuid("id").primaryKey().defaultRandom(),
  nombre: text("nombre").notNull(),
  deporte: text("deporte").notNull(),
  superficie: text("superficie").notNull(),
  techada: boolean("techada").notNull(),
  capacidad: integer("capacidad").notNull(),
  estado: text("estado", {
    enum: ["activa", "mantenimiento", "inactiva"],
  }).notNull(),
  planoX: numeric("plano_x", { mode: "number" }).notNull(),
  planoY: numeric("plano_y", { mode: "number" }).notNull(),
  planoGiro: integer("plano_giro").notNull(),
  precioFeriado: integer("precio_feriado"),
  tarifaDia: integer("tarifa_dia"),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

export const fotoCancha = pgTable("foto_cancha", {
  id: uuid("id").primaryKey().defaultRandom(),
  canchaId: uuid("cancha_id").notNull(),
  clave: text("clave").notNull(),
  orden: integer("orden").notNull(),
});

export const horarioOperacion = pgTable(
  "horario_operacion",
  {
    empresaId: uuid("empresa_id").notNull(),
    diaSemana: integer("dia_semana").notNull(),
    abre: boolean("abre").notNull(),
    apertura: time("apertura").notNull(),
    cierre: time("cierre").notNull(),
  },
  (tabla) => [primaryKey({ columns: [tabla.empresaId, tabla.diaSemana] })],
);

export const tarifa = pgTable("tarifa", {
  id: uuid("id").primaryKey().defaultRandom(),
  canchaId: uuid("cancha_id").notNull(),
  dias: integer("dias").array().notNull(),
  desde: time("desde").notNull(),
  hasta: time("hasta").notNull(),
  precio: integer("precio").notNull(),
});

export const diaEspecial = pgTable(
  "dia_especial",
  {
    empresaId: uuid("empresa_id").notNull(),
    fecha: date("fecha").notNull(),
    tipo: text("tipo", {
      enum: ["feriado_cerrado", "cierre_propio"],
    }).notNull(),
    motivo: text("motivo"),
  },
  (tabla) => [primaryKey({ columns: [tabla.empresaId, tabla.fecha] })],
);

export const bloqueo = pgTable("bloqueo", {
  id: uuid("id").primaryKey().defaultRandom(),
  canchaId: uuid("cancha_id"),
  rango: rangoHorario("rango").notNull(),
  motivo: text("motivo").notNull(),
  creadoPor: uuid("creado_por").notNull(),
});

export const politica = pgTable("politica", {
  empresaId: uuid("empresa_id").primaryKey(),
  separacionMin: integer("separacion_min").notNull(),
  avisoPagoMin: integer("aviso_pago_min").notNull(),
  anticipacionMinHoras: integer("anticipacion_min_horas").notNull(),
  anticipacionMaxDias: integer("anticipacion_max_dias").notNull(),
  cancelacionHoras: integer("cancelacion_horas").notNull(),
  adelantoEventoPct: integer("adelanto_evento_pct").notNull(),
  plazoAdelantoDias: integer("plazo_adelanto_dias").notNull(),
  tarifaComplejoDia: integer("tarifa_complejo_dia"),
});

export const medioPago = pgTable(
  "medio_pago",
  {
    empresaId: uuid("empresa_id").notNull(),
    tipo: text("tipo", { enum: ["yape", "plin", "culqi"] }).notNull(),
    qrClave: text("qr_clave"),
    numero: text("numero"),
    titular: text("titular"),
    activo: boolean("activo").notNull(),
  },
  (tabla) => [primaryKey({ columns: [tabla.empresaId, tabla.tipo] })],
);

export const auditoria = pgTable("auditoria", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  usuarioId: uuid("usuario_id").notNull(),
  accion: text("accion").notNull(),
  antes: jsonb("antes"),
  despues: jsonb("despues"),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

export const reserva = pgTable("reserva", {
  id: uuid("id").primaryKey().defaultRandom(),
  canchaId: uuid("cancha_id").notNull(),
  rango: rangoHorario("rango").notNull(),
  turnos: integer("turnos").notNull(),
  monto: integer("monto").notNull(),
  estado: text("estado", { enum: ["separada", "por_verificar", "pagada", "vencida", "cancelada", "no_se_presento"] }).notNull(),
  venceEn: timestamp("vence_en", { withTimezone: true }),
  usuarioId: uuid("usuario_id"),
  clienteMostradorId: uuid("cliente_mostrador_id"),
  clienteNombre: text("cliente_nombre").notNull(),
  clienteCorreo: text("cliente_correo"),
  clienteCelular: text("cliente_celular"),
  motivo: text("motivo"),
  reprogramadaDesde: rangoHorario("reprogramada_desde"),
  diferenciaPorCobrar: integer("diferencia_por_cobrar").notNull(),
  origen: text("origen", { enum: ["web", "mostrador", "evento"] }).notNull(),
  cobradaPor: uuid("cobrada_por"),
  eventoId: uuid("evento_id"),
  creadaEn: timestamp("creada_en", { withTimezone: true }).notNull().defaultNow(),
  recordatorioPara: timestamp("recordatorio_para", { withTimezone: true }),
});

export const pago = pgTable("pago", {
  id: uuid("id").primaryKey().defaultRandom(),
  reservaId: uuid("reserva_id").notNull(),
  medio: text("medio", { enum: ["yape", "plin", "efectivo", "culqi"] }).notNull(),
  monto: integer("monto").notNull(),
  capturaClave: text("captura_clave"),
  numeroOperacion: text("numero_operacion"),
  estado: text("estado", { enum: ["por_verificar", "confirmado", "rechazado"] }).notNull(),
  verificadoPor: uuid("verificado_por"),
  verificadoEn: timestamp("verificado_en", { withTimezone: true }),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

export const devolucion = pgTable("devolucion", {
  id: uuid("id").primaryKey().defaultRandom(),
  reservaId: uuid("reserva_id"),
  eventoId: uuid("evento_id"),
  monto: integer("monto").notNull(),
  estado: text("estado", { enum: ["pendiente", "hecha"] }).notNull(),
  motivo: text("motivo"),
  creadaEn: timestamp("creada_en", { withTimezone: true }).notNull().defaultNow(),
  medio: text("medio", { enum: ["efectivo", "yape", "plin"] }),
  hechaPor: uuid("hecha_por"),
  hechaEn: timestamp("hecha_en", { withTimezone: true }),
  turnoId: uuid("turno_id"),
});

export const reservaHistorial = pgTable("reserva_historial", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  reservaId: uuid("reserva_id").notNull(),
  de: text("de"),
  a: text("a").notNull(),
  usuarioId: uuid("usuario_id"),
  motivo: text("motivo"),
});

const MEDIOS_CAJA = ["efectivo", "yape", "plin"] as const;

export const turnoCaja = pgTable("turno_caja", {
  id: uuid("id").primaryKey().defaultRandom(),
  usuarioId: uuid("usuario_id").notNull(),
  usuarioNombre: text("usuario_nombre").notNull(),
  inicial: integer("inicial").notNull(),
  estado: text("estado", { enum: ["abierto", "cerrado"] }).notNull(),
  abiertoEn: timestamp("abierto_en", { withTimezone: true }).notNull().defaultNow(),
  cerradoEn: timestamp("cerrado_en", { withTimezone: true }),
  esperadoEfectivo: integer("esperado_efectivo"),
  esperadoYape: integer("esperado_yape"),
  esperadoPlin: integer("esperado_plin"),
  contadoEfectivo: integer("contado_efectivo"),
  contadoYape: integer("contado_yape"),
  contadoPlin: integer("contado_plin"),
});

export const movimientoCaja = pgTable("movimiento_caja", {
  id: uuid("id").primaryKey().defaultRandom(),
  turnoId: uuid("turno_id").notNull(),
  tipo: text("tipo", { enum: ["reserva", "diferencia", "venta", "evento", "cochera", "ingreso", "egreso", "devolucion", "anulacion"] }).notNull(),
  medio: text("medio", { enum: MEDIOS_CAJA }).notNull(),
  monto: integer("monto").notNull(),
  motivo: text("motivo"),
  reservaId: uuid("reserva_id"),
  ventaId: uuid("venta_id"),
  devolucionId: uuid("devolucion_id"),
  eventoId: uuid("evento_id"),
  estadiaId: uuid("estadia_id"),
  numeroOperacion: text("numero_operacion"),
  creadoPor: uuid("creado_por").notNull(),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

export const clienteMostrador = pgTable("cliente_mostrador", {
  id: uuid("id").primaryKey().defaultRandom(),
  dni: text("dni").notNull(),
  nombre: text("nombre").notNull(),
  celular: text("celular").notNull(),
  correo: text("correo"),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

export const comprobante = pgTable("comprobante", {
  /** Correlativo del complejo: sale de la secuencia de la base (puede saltar un número si un cobro falla). */
  numero: bigint("numero", { mode: "number" }).primaryKey().default(sql`nextval('comprobante_numero')`),
  ventaId: uuid("venta_id"),
  reservaId: uuid("reserva_id"),
  pagoEventoId: uuid("pago_evento_id"),
  documentoTipo: text("documento_tipo", { enum: ["dni", "ruc"] }),
  documentoNumero: text("documento_numero"),
  clienteNombre: text("cliente_nombre"),
  detalle: jsonb("detalle").$type<{ descripcion: string; cantidad: number; precio: number }[]>().notNull(),
  total: integer("total").notNull(),
  medio: text("medio", { enum: MEDIOS_CAJA }).notNull(),
  emitidoPor: uuid("emitido_por").notNull(),
  emitidoEn: timestamp("emitido_en", { withTimezone: true }).notNull().defaultNow(),
});

export const producto = pgTable("producto", {
  id: uuid("id").primaryKey().defaultRandom(),
  nombre: text("nombre").notNull(),
  categoria: text("categoria", { enum: ["bebidas", "snacks", "golosinas", "cervezas", "otros"] }).notNull(),
  codigo: text("codigo").notNull(),
  precio: integer("precio").notNull(),
  costo: integer("costo").notNull(),
  fotoClave: text("foto_clave"),
  stock: integer("stock").notNull(),
  stockMinimo: integer("stock_minimo").notNull(),
  activo: boolean("activo").notNull(),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

/** Solo se agregan filas: el historial de stock no se edita ni se borra. */
export const movimientoInventario = pgTable("movimiento_inventario", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  productoId: uuid("producto_id").notNull(),
  tipo: text("tipo", { enum: ["inicial", "entrada", "ajuste", "venta", "anulacion"] }).notNull(),
  cantidad: integer("cantidad").notNull(),
  stockDespues: integer("stock_despues").notNull(),
  motivo: text("motivo"),
  ventaId: uuid("venta_id"),
  usuarioId: uuid("usuario_id").notNull(),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

export const venta = pgTable("venta", {
  id: uuid("id").primaryKey(),
  turnoId: uuid("turno_id").notNull(),
  total: integer("total").notNull(),
  medio: text("medio", { enum: MEDIOS_CAJA }).notNull(),
  recibido: integer("recibido"),
  numeroOperacion: text("numero_operacion"),
  estado: text("estado", { enum: ["cobrada", "anulada"] }).notNull().default("cobrada"),
  motivoAnulacion: text("motivo_anulacion"),
  anuladaPor: uuid("anulada_por"),
  anuladaEn: timestamp("anulada_en", { withTimezone: true }),
  creadaPor: uuid("creada_por").notNull(),
  creadaEn: timestamp("creada_en", { withTimezone: true }).notNull().defaultNow(),
});

/** Copia del nombre y del precio al vender: el comprobante no cambia si luego cambia el producto. */
export const ventaLinea = pgTable(
  "venta_linea",
  {
    ventaId: uuid("venta_id").notNull(),
    productoId: uuid("producto_id").notNull(),
    nombre: text("nombre").notNull(),
    cantidad: integer("cantidad").notNull(),
    precio: integer("precio").notNull(),
  },
  (tabla) => [primaryKey({ columns: [tabla.ventaId, tabla.productoId] })],
);

export const evento = pgTable("evento", {
  id: uuid("id").primaryKey().defaultRandom(),
  tipo: text("tipo", { enum: ["campeonato", "concierto", "corporativo", "celebracion", "otro"] }).notNull(),
  usuarioId: uuid("usuario_id"),
  clienteMostradorId: uuid("cliente_mostrador_id"),
  clienteNombre: text("cliente_nombre").notNull(),
  clienteCorreo: text("cliente_correo"),
  contactoNombre: text("contacto_nombre").notNull(),
  contactoCelular: text("contacto_celular").notNull(),
  primerDia: date("primer_dia").notNull(),
  ultimoDia: date("ultimo_dia").notNull(),
  complejoCompleto: boolean("complejo_completo").notNull(),
  asistentes: integer("asistentes").notNull(),
  aforo: integer("aforo"),
  comentario: text("comentario"),
  totalCalculado: integer("total_calculado").notNull(),
  total: integer("total").notNull(),
  motivoAjuste: text("motivo_ajuste"),
  adelanto: integer("adelanto"),
  pagado: integer("pagado").notNull().default(0),
  estado: text("estado", { enum: ["solicitado", "aprobado", "confirmado", "finalizado", "rechazado", "cancelado"] }).notNull(),
  motivo: text("motivo"),
  venceEn: timestamp("vence_en", { withTimezone: true }),
  aprobadoPor: uuid("aprobado_por"),
  aprobadoEn: timestamp("aprobado_en", { withTimezone: true }),
  creadoPor: uuid("creado_por").notNull(),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

/** Copia de la tarifa por día de cada cancha al pedir: el total no cambia si luego cambia la tarifa. */
export const eventoCancha = pgTable(
  "evento_cancha",
  {
    eventoId: uuid("evento_id").notNull(),
    canchaId: uuid("cancha_id").notNull(),
    tarifaDia: integer("tarifa_dia"),
  },
  (tabla) => [primaryKey({ columns: [tabla.eventoId, tabla.canchaId] })],
);

export const pagoEvento = pgTable("pago_evento", {
  id: uuid("id").primaryKey(),
  eventoId: uuid("evento_id").notNull(),
  turnoId: uuid("turno_id").notNull(),
  medio: text("medio", { enum: MEDIOS_CAJA }).notNull(),
  monto: integer("monto").notNull(),
  recibido: integer("recibido"),
  numeroOperacion: text("numero_operacion"),
  creadoPor: uuid("creado_por").notNull(),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

export const tipoEntrada = pgTable("tipo_entrada", {
  id: uuid("id").primaryKey().defaultRandom(),
  eventoId: uuid("evento_id").notNull(),
  nombre: text("nombre").notNull(),
  cantidad: integer("cantidad").notNull(),
});

export const entrada = pgTable("entrada", {
  id: uuid("id").primaryKey().defaultRandom(),
  tipoEntradaId: uuid("tipo_entrada_id").notNull(),
  eventoId: uuid("evento_id").notNull(),
  codigo: text("codigo").notNull(),
  estado: text("estado", { enum: ["valida", "usada", "anulada"] }).notNull().default("valida"),
  usadaPor: uuid("usada_por"),
  usadaEn: timestamp("usada_en", { withTimezone: true }),
  motivoAnulacion: text("motivo_anulacion"),
  anuladaPor: uuid("anulada_por"),
  anuladaEn: timestamp("anulada_en", { withTimezone: true }),
});

/** Cada intento en la puerta, válido o no: solo inserción. */
export const registroIngreso = pgTable("registro_ingreso", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  entradaId: uuid("entrada_id"),
  codigo: text("codigo").notNull(),
  resultado: text("resultado", { enum: ["valida", "no_existe", "otro_evento", "otra_fecha", "usada", "anulada"] }).notNull(),
  gariteroId: uuid("garitero_id").notNull(),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

export const cochera = pgTable("cochera", {
  empresaId: uuid("empresa_id").primaryKey(),
  espacios: integer("espacios").notNull(),
  tarifaHora: integer("tarifa_hora").notNull(),
  horasGratis: integer("horas_gratis").notNull(),
  activa: boolean("activa").notNull(),
});

export const estadiaCochera = pgTable("estadia_cochera", {
  id: uuid("id").primaryKey(),
  placa: text("placa").notNull(),
  tipo: text("tipo", { enum: ["auto", "moto", "otro"] }).notNull(),
  reservaId: uuid("reserva_id"),
  ingreso: timestamp("ingreso", { withTimezone: true }).notNull().defaultNow(),
  ingresoPor: uuid("ingreso_por").notNull(),
  salida: timestamp("salida", { withTimezone: true }),
  salidaPor: uuid("salida_por"),
  minutos: integer("minutos"),
  monto: integer("monto"),
  medio: text("medio", { enum: MEDIOS_CAJA }),
  turnoId: uuid("turno_id"),
});

/** Campana (RF-NOT-03): un aviso va a una persona o a un rol. */
export const aviso = pgTable("aviso", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  paraUsuario: uuid("para_usuario"),
  paraRol: text("para_rol", { enum: ["caja", "admin"] }),
  tipo: text("tipo").notNull(),
  texto: text("texto").notNull(),
  enlace: text("enlace").notNull(),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

export const avisoLectura = pgTable(
  "aviso_lectura",
  {
    avisoId: bigint("aviso_id", { mode: "number" }).notNull(),
    usuarioId: uuid("usuario_id").notNull(),
    leidoEn: timestamp("leido_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (tabla) => [primaryKey({ columns: [tabla.avisoId, tabla.usuarioId] })],
);

export const avisoMarca = pgTable("aviso_marca", {
  usuarioId: uuid("usuario_id").primaryKey(),
  leidoHasta: timestamp("leido_hasta", { withTimezone: true }).notNull(),
});

export const conocimiento = pgTable("conocimiento", {
  id: uuid("id").primaryKey().defaultRandom(),
  titulo: text("titulo").notNull(),
  texto: text("texto").notNull(),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  actualizadoEn: timestamp("actualizado_en", { withTimezone: true }).notNull().defaultNow(),
});
