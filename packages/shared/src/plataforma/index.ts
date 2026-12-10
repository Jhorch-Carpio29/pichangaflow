import { z } from "zod";

const fecha = z.iso.date("Elige una fecha válida.");

/** Grupos de acciones de la auditoría global para filtrar (RF-AG-07). */
export const ACCIONES_AUDITORIA_GLOBAL = {
  altas: ["empresa.alta", "empresa.alta_fallida", "empresa.reintento_alta"],
  ediciones: ["empresa.edicion"],
  suspensiones: ["empresa.suspension", "empresa.reactivacion"],
  invitaciones: ["empresa.invitacion_admin"],
  planes: ["plan.crear", "plan.editar"],
  pagos: ["suscripcion.pago"],
  conocimiento: ["conocimiento_global.crear", "conocimiento_global.editar", "conocimiento_global.borrar"],
  ingresos: ["ingreso"],
} as const;

export type GrupoAuditoriaGlobal = keyof typeof ACCIONES_AUDITORIA_GLOBAL;

export const esquemaFiltrosAuditoriaGlobal = z.object({
  grupo: z.enum(Object.keys(ACCIONES_AUDITORIA_GLOBAL) as [GrupoAuditoriaGlobal, ...GrupoAuditoriaGlobal[]]).optional(),
  desde: fecha.optional(),
  hasta: fecha.optional(),
  /** Para la página siguiente: solo registros con id menor. */
  antesDe: z.coerce.number().int().positive().optional(),
});

export const esquemaRegistroGlobal = z.object({
  id: z.number().int(),
  usuario: z.string().nullable(),
  accion: z.string(),
  antes: z.unknown(),
  despues: z.unknown(),
  ip: z.string().nullable(),
  creadoEn: z.iso.datetime({ offset: true }),
});

export const esquemaPaginaAuditoriaGlobal = z.object({
  registros: z.array(esquemaRegistroGlobal),
  /** Valor de `antesDe` para la página siguiente, o `null` si no hay más. */
  siguiente: z.number().int().nullable(),
});

const cifras = z.object({ reservas: z.number().int(), ventas: z.number().int(), mensajes: z.number().int() });

/** El panel global (RF-AG-06): todo sale de la base de control. */
export const esquemaPanelGlobal = z.object({
  hoy: fecha,
  empresas: z.object({ activas: z.number().int(), suspendidas: z.number().int(), conError: z.number().int(), preparando: z.number().int() }),
  totalHoy: cifras,
  totalMes: cifras,
  porEmpresa: z.array(z.object({ id: z.uuid(), nombre: z.string(), subdominio: z.string(), estado: z.string(), hoy: cifras, mes: cifras })),
  errores: z.array(z.object({ id: z.number().int(), empresa: z.string().nullable(), creadoEn: z.iso.datetime({ offset: true }) })),
});

export const ESTADOS_SUSCRIPCION = ["al_dia", "por_vencer", "vencida", "sin_pagos"] as const;
export const MEDIOS_SUSCRIPCION = ["transferencia", "yape", "plin", "efectivo", "otro"] as const;

export const esquemaSuscripcion = z.object({
  empresaId: z.uuid(),
  nombre: z.string(),
  estadoEmpresa: z.string(),
  plan: z.string(),
  precioMensual: z.number().int(),
  pagadaHasta: fecha.nullable(),
  estado: z.enum(ESTADOS_SUSCRIPCION),
});

export const esquemaNuevoPagoSuscripcion = z.object({
  monto: z.number().int().min(0, "El monto no puede ser negativo.").max(100_000_000),
  meses: z.number().int().min(1, "Mínimo 1 mes.").max(12, "Máximo 12 meses."),
  medio: z.enum(MEDIOS_SUSCRIPCION),
  nota: z.string().trim().max(200, "Usa como máximo 200 caracteres.").optional(),
});

export const esquemaPagoSuscripcion = esquemaNuevoPagoSuscripcion.extend({
  id: z.uuid(),
  nota: z.string().nullable(),
  desde: fecha,
  hasta: fecha,
  creadoEn: z.iso.datetime({ offset: true }),
});

export type FiltrosAuditoriaGlobal = z.infer<typeof esquemaFiltrosAuditoriaGlobal>;
export type RegistroGlobal = z.infer<typeof esquemaRegistroGlobal>;
export type PaginaAuditoriaGlobal = z.infer<typeof esquemaPaginaAuditoriaGlobal>;
export type PanelGlobal = z.infer<typeof esquemaPanelGlobal>;
export type EstadoSuscripcion = (typeof ESTADOS_SUSCRIPCION)[number];
export type Suscripcion = z.infer<typeof esquemaSuscripcion>;
export type NuevoPagoSuscripcion = z.infer<typeof esquemaNuevoPagoSuscripcion>;
export type PagoSuscripcion = z.infer<typeof esquemaPagoSuscripcion>;
