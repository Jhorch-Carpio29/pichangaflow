import { z } from "zod";
import type { Rol } from "../acceso";

/** A quién va un aviso de rol: `caja` lo ven cajeros y admin; `admin`, solo el admin. */
export const esquemaRolAviso = z.enum(["caja", "admin"]);

export const TIPOS_AVISO = [
  "pago.por_verificar",
  "reserva.cancelada_por_cliente",
  "evento.solicitado",
  "stock.bajo",
  "pago.confirmado",
  "pago.rechazado",
  "reserva.cancelada",
  "reserva.reprogramada",
  "evento.aprobado",
  "evento.rechazado",
  "evento.cancelado",
  "reserva.recordatorio",
] as const;

export const esquemaTipoAviso = z.enum(TIPOS_AVISO);

export const esquemaAviso = z.object({
  id: z.number().int(),
  tipo: esquemaTipoAviso,
  texto: z.string(),
  enlace: z.string(),
  creadoEn: z.string(),
  leido: z.boolean(),
});

export const esquemaPaginaAvisos = z.object({ avisos: z.array(esquemaAviso), hayMas: z.boolean() });

export const esquemaSinLeer = z.object({ total: z.number().int().min(0) });

export const esquemaFiltrosAvisos = z.object({ antesDe: z.coerce.number().int().positive().optional() });

/** La campana muestra "99+" desde aquí. */
export const MAXIMO_SIN_LEER = 100;
export const AVISOS_POR_PAGINA = 20;

export type RolAviso = z.infer<typeof esquemaRolAviso>;

/** Qué roles de aviso ve cada rol (FR-004): el admin también ve lo de caja. */
export function rolesQueVe(rol: Rol): RolAviso[] {
  if (rol === "admin_empresa") return ["caja", "admin"];
  if (rol === "cajero") return ["caja"];
  return [];
}

/** Si un mensaje en vivo de la campana le toca a esta persona: así solo recargan las pantallas que deben. */
export function leToca(para: string | undefined, usuarioId: string, rol: Rol): boolean {
  if (!para) return false;
  return para === usuarioId || (rolesQueVe(rol) as string[]).includes(para);
}
export type TipoAviso = z.infer<typeof esquemaTipoAviso>;
export type Aviso = z.infer<typeof esquemaAviso>;
export type PaginaAvisos = z.infer<typeof esquemaPaginaAvisos>;
