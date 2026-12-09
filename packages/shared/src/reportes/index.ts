import { z } from "zod";

/** Reportes del admin de empresa (009). Montos en céntimos y fechas "AAAA-MM-DD" de Lima. */

export const MAXIMO_DIAS_REPORTE = 366;
export const AGRUPACIONES = { dia: "Día", semana: "Semana", mes: "Mes" } as const;
export type Agrupacion = keyof typeof AGRUPACIONES;
export const MEDIOS_REPORTE = { efectivo: "Efectivo", yape: "Yape", plin: "Plin", culqi: "Tarjeta" } as const;
export type MedioReporte = keyof typeof MEDIOS_REPORTE;
export const ORIGENES_INGRESO = { reservas: "Reservas", tienda: "Tienda", eventos: "Eventos", cochera: "Cochera" } as const;
export type OrigenIngreso = keyof typeof ORIGENES_INGRESO;

const fecha = z.iso.date("Elige una fecha válida.");

export const esquemaRango = z.object({ desde: fecha, hasta: fecha });

export const esquemaFiltrosReporte = esquemaRango.extend({
  agrupar: z.enum(["dia", "semana", "mes"]).default("dia"),
  canchaId: z.uuid().optional(),
  medio: z.enum(["efectivo", "yape", "plin", "culqi"]).optional(),
  usuarioId: z.uuid().optional(),
});

const porMedio = z.object({ efectivo: z.number().int(), yape: z.number().int(), plin: z.number().int(), culqi: z.number().int() });

export const esquemaIngresosPorOrigen = z.object({
  reservas: z.number().int(),
  tienda: z.number().int(),
  eventos: z.number().int(),
  cochera: z.number().int(),
  /** Devoluciones hechas, en negativo. */
  devoluciones: z.number().int(),
  total: z.number().int(),
});

export const esquemaResumenDia = z.object({
  fecha,
  canchas: z.array(
    z.object({ id: z.uuid(), nombre: z.string(), horasAbiertas: z.number(), horasReservadas: z.number(), porcentaje: z.number().int(), cerrada: z.boolean() }),
  ),
  ingresos: esquemaIngresosPorOrigen.extend({ porMedio }),
  pagosPorVerificar: z.number().int(),
  stockBajo: z.array(z.object({ id: z.uuid(), nombre: z.string(), stock: z.number().int(), minimo: z.number().int() })),
  proximosEventos: z.array(z.object({ id: z.uuid(), tipo: z.string(), cliente: z.string(), primerDia: fecha, ultimoDia: fecha, estado: z.string() })),
  turnosAbiertos: z.array(z.object({ id: z.uuid(), usuarioNombre: z.string(), abiertoEn: z.iso.datetime({ offset: true }) })),
});

export const esquemaReporteIngresos = z.object({
  periodos: z.array(esquemaIngresosPorOrigen.extend({ inicio: fecha })),
  total: esquemaIngresosPorOrigen,
  porMedio,
});

export const esquemaReporteOcupacion = z.object({
  celdas: z.array(
    z.object({ diaSemana: z.number().int().min(1).max(7), hora: z.number().int().min(0).max(23), horasAbiertas: z.number(), horasReservadas: z.number(), porcentaje: z.number().int() }),
  ),
  porcentaje: z.number().int(),
});

export const esquemaRankings = z.object({
  canchas: z.array(z.object({ id: z.uuid(), nombre: z.string(), horas: z.number(), monto: z.number().int() })),
  productos: z.array(z.object({ id: z.uuid(), nombre: z.string(), unidades: z.number().int(), monto: z.number().int() })),
});

export const ORDENES_CLIENTES = { reservas: "Reservas", gasto: "Gasto", ultimaVisita: "Última visita", inasistencias: "Inasistencias" } as const;
export type OrdenClientes = keyof typeof ORDENES_CLIENTES;
export const TAMANO_PAGINA = 50;

export const esquemaFiltrosClientes = z.object({
  buscar: z.string().trim().max(80).optional(),
  orden: z.enum(["reservas", "gasto", "ultimaVisita", "inasistencias"]).default("reservas"),
  pagina: z.coerce.number().int().min(1).default(1),
});

export const esquemaClienteFrecuente = z.object({
  clave: z.uuid(),
  nombre: z.string(),
  dni: z.string().nullable(),
  correo: z.string().nullable(),
  celular: z.string().nullable(),
  reservas: z.number().int(),
  gasto: z.number().int(),
  ultimaVisita: z.iso.datetime({ offset: true }).nullable(),
  inasistencias: z.number().int(),
});

export const esquemaPaginaClientes = z.object({ filas: z.array(esquemaClienteFrecuente), total: z.number().int(), pagina: z.number().int() });

/** Grupos de acciones para filtrar la auditoría, con los prefijos de cada uno. */
export const CATEGORIAS_AUDITORIA = {
  pagos: { nombre: "Pagos y devoluciones", prefijos: ["pago.", "devolucion.", "reserva.diferencia"] },
  reservas: { nombre: "Reservas", prefijos: ["reserva.cancelar", "reserva.reprogramar", "reserva.inasistencia", "reserva.mostrador"] },
  caja: { nombre: "Caja y tienda", prefijos: ["caja.", "venta.", "inventario.", "producto."] },
  eventos: { nombre: "Eventos y entradas", prefijos: ["evento.", "entrada.", "entradas."] },
  cochera: { nombre: "Cochera", prefijos: ["cochera."] },
  precios: { nombre: "Precios y tarifas", prefijos: ["tarifas.", "cancha.tarifa_dia", "politica.", "politicas."] },
  configuracion: { nombre: "Configuración", prefijos: ["horario.", "cancha.", "bloqueo.", "cierre.", "perfil.", "marca.", "medio_pago."] },
} as const;
export type CategoriaAuditoria = keyof typeof CATEGORIAS_AUDITORIA;

export const esquemaFiltrosAuditoria = z.object({
  desde: fecha.optional(),
  hasta: fecha.optional(),
  usuarioId: z.uuid().optional(),
  categoria: z.enum(Object.keys(CATEGORIAS_AUDITORIA) as [CategoriaAuditoria, ...CategoriaAuditoria[]]).optional(),
  antesDe: z.coerce.number().int().positive().optional(),
});

export const esquemaRegistroAuditoria = z.object({
  id: z.number().int(),
  creadoEn: z.iso.datetime({ offset: true }),
  usuarioId: z.uuid(),
  usuarioNombre: z.string(),
  accion: z.string(),
  texto: z.string(),
  antes: z.unknown().nullable(),
  despues: z.unknown().nullable(),
});

export const esquemaPaginaAuditoria = z.object({
  filas: z.array(esquemaRegistroAuditoria),
  hayMas: z.boolean(),
  personas: z.array(z.object({ id: z.uuid(), nombre: z.string() })),
});

export type FiltrosReporte = z.infer<typeof esquemaFiltrosReporte>;
export type IngresosPorOrigen = z.infer<typeof esquemaIngresosPorOrigen>;
export type ResumenDia = z.infer<typeof esquemaResumenDia>;
export type ReporteIngresos = z.infer<typeof esquemaReporteIngresos>;
export type ReporteOcupacion = z.infer<typeof esquemaReporteOcupacion>;
export type Rankings = z.infer<typeof esquemaRankings>;
export type FiltrosClientes = z.infer<typeof esquemaFiltrosClientes>;
export type ClienteFrecuente = z.infer<typeof esquemaClienteFrecuente>;
export type PaginaClientes = z.infer<typeof esquemaPaginaClientes>;
export type FiltrosAuditoria = z.infer<typeof esquemaFiltrosAuditoria>;
export type RegistroAuditoria = z.infer<typeof esquemaRegistroAuditoria>;
export type PaginaAuditoria = z.infer<typeof esquemaPaginaAuditoria>;
