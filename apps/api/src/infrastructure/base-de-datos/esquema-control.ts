import type { FichaPersonal } from "@pichangaflow/shared";
import { bigint, boolean, date, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const usuario = pgTable("usuario", {
  id: uuid("id").primaryKey().defaultRandom(),
  correo: text("correo").notNull().unique(),
  hashClave: text("hash_clave"),
  nombre: text("nombre").notNull(),
  esAdminGlobal: boolean("es_admin_global").notNull().default(false),
  dni: text("dni"),
  correoConfirmado: boolean("correo_confirmado").notNull().default(false),
  aceptoDatosEn: timestamp("acepto_datos_en", { withTimezone: true }),
  celular: text("celular"),
  eliminadoEn: timestamp("eliminado_en", { withTimezone: true }),
});

export const sesion = pgTable("sesion", {
  hashToken: text("hash_token").primaryKey(),
  usuarioId: uuid("usuario_id")
    .notNull()
    .references(() => usuario.id),
  venceEn: timestamp("vence_en", { withTimezone: true }).notNull(),
  ambito: text("ambito").notNull(),
});

export const membresia = pgTable("membresia", {
  usuarioId: uuid("usuario_id").notNull(),
  empresaId: uuid("empresa_id").notNull(),
  rol: text("rol", { enum: ["admin_empresa", "cajero", "garitero"] }).notNull(),
  activa: boolean("activa").notNull().default(true),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  /** Datos opcionales del trabajador en este complejo (013). */
  ficha: jsonb("ficha").$type<FichaPersonal>(),
});

export const tokenAcceso = pgTable("token_acceso", {
  hashToken: text("hash_token").primaryKey(),
  usuarioId: uuid("usuario_id").notNull(),
  tipo: text("tipo", { enum: ["invitacion", "confirmacion", "recuperacion", "cambio_correo"] }).notNull(),
  dato: text("dato"),
  empresaId: uuid("empresa_id"),
  venceEn: timestamp("vence_en", { withTimezone: true }).notNull(),
  usadoEn: timestamp("usado_en", { withTimezone: true }),
});

export const intentoIngreso = pgTable("intento_ingreso", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  correo: text("correo").notNull(),
  ip: text("ip").notNull(),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

export const plan = pgTable("plan", {
  id: uuid("id").primaryKey().defaultRandom(),
  nombre: text("nombre").notNull(),
  maxCanchas: integer("max_canchas").notNull(),
  maxPersonal: integer("max_personal").notNull(),
  precioMensual: integer("precio_mensual").notNull().default(0),
});

export const empresa = pgTable("empresa", {
  id: uuid("id").primaryKey().defaultRandom(),
  nombre: text("nombre").notNull(),
  ruc: text("ruc").notNull(),
  subdominio: text("subdominio").notNull(),
  estado: text("estado", { enum: ["preparando", "activa", "suspendida", "con_error"] }).notNull(),
  planId: uuid("plan_id")
    .notNull()
    .references(() => plan.id),
  nombreBase: text("nombre_base").notNull(),
  colorMarca: text("color_marca"),
  logoClave: text("logo_clave"),
  pagadaHasta: date("pagada_hasta"),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

export const auditoriaGlobal = pgTable("auditoria_global", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  usuarioId: uuid("usuario_id").references(() => usuario.id),
  accion: text("accion").notNull(),
  antes: jsonb("antes"),
  despues: jsonb("despues"),
  ip: text("ip"),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

export const feriadoNacional = pgTable("feriado_nacional", {
  fecha: date("fecha").primaryKey(),
  nombre: text("nombre").notNull(),
});

/** Dónde reservó cada cliente y qué complejos marcó como favoritos (historial sin consultar todas las empresas). */
export const clienteEmpresa = pgTable(
  "cliente_empresa",
  {
    usuarioId: uuid("usuario_id").notNull(),
    empresaId: uuid("empresa_id").notNull(),
    reservoEn: timestamp("reservo_en", { withTimezone: true }),
    favorito: boolean("favorito").notNull().default(false),
    favoritoEn: timestamp("favorito_en", { withTimezone: true }),
  },
  (tabla) => [primaryKey({ columns: [tabla.usuarioId, tabla.empresaId] })],
);

export const usoChatbot = pgTable(
  "uso_chatbot",
  {
    empresaId: uuid("empresa_id").notNull(),
    quien: text("quien").notNull(),
    fecha: date("fecha").notNull(),
    mensajes: integer("mensajes").notNull().default(0),
  },
  (tabla) => [primaryKey({ columns: [tabla.empresaId, tabla.quien, tabla.fecha] })],
);

export const pagoSuscripcion = pgTable("pago_suscripcion", {
  id: uuid("id").primaryKey().defaultRandom(),
  empresaId: uuid("empresa_id").notNull(),
  monto: integer("monto").notNull(),
  meses: integer("meses").notNull(),
  medio: text("medio").notNull(),
  nota: text("nota"),
  desde: date("desde").notNull(),
  hasta: date("hasta").notNull(),
  registradoPor: uuid("registrado_por"),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

export const avisoSuscripcion = pgTable(
  "aviso_suscripcion",
  { empresaId: uuid("empresa_id").notNull(), vence: date("vence").notNull() },
  (tabla) => [primaryKey({ columns: [tabla.empresaId, tabla.vence] })],
);

export const actividadDiaria = pgTable(
  "actividad_diaria",
  {
    empresaId: uuid("empresa_id").notNull(),
    fecha: date("fecha").notNull(),
    reservas: integer("reservas").notNull().default(0),
    ventas: integer("ventas").notNull().default(0),
  },
  (tabla) => [primaryKey({ columns: [tabla.empresaId, tabla.fecha] })],
);

export const conocimientoGlobal = pgTable("conocimiento_global", {
  id: uuid("id").primaryKey().defaultRandom(),
  titulo: text("titulo").notNull(),
  texto: text("texto").notNull(),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  actualizadoEn: timestamp("actualizado_en", { withTimezone: true }).notNull().defaultNow(),
});

export const usoChatbotGlobal = pgTable(
  "uso_chatbot_global",
  { quien: text("quien").notNull(), fecha: date("fecha").notNull(), mensajes: integer("mensajes").notNull().default(0) },
  (tabla) => [primaryKey({ columns: [tabla.quien, tabla.fecha] })],
);
