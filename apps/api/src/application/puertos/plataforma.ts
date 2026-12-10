import type { NuevoPagoSuscripcion, PagoSuscripcion } from "@pichangaflow/shared";

type Cifras = { reservas: number; ventas: number; mensajes: number };

/** Una empresa con sus cifras de hoy y del mes, leídas solo de la base de control. */
export type ActividadEmpresa = { id: string; nombre: string; subdominio: string; estado: string; hoy: Cifras; mes: Cifras };

export type RegistroGlobalGuardado = { id: number; usuario: string | null; accion: string; antes: unknown; despues: unknown; ip: string | null; creadoEn: Date };

export type FiltroAuditoriaGlobal = { acciones: readonly string[] | null; desde: Date | null; hasta: Date | null; antesDe: number | null; tamano: number };

export type SuscripcionGuardada = { empresaId: string; nombre: string; estadoEmpresa: string; plan: string; precioMensual: number; pagadaHasta: string | null };

export type PagoNuevo = NuevoPagoSuscripcion & { empresaId: string; registradoPor: string };

/** Empresa cuyo admin hay que avisar del vencimiento. */
export type VencimientoPorAvisar = { empresaId: string; nombre: string; subdominio: string; precioMensual: number };

/** Lo que el Admin Global ve de la plataforma, todo en la base de control (RF-AG-06 a 09). */
export interface RepositorioPlataforma {
  /** Suma reservas o ventas del día de una empresa en un solo viaje; atómico con pedidos a la vez. */
  sumarActividad(empresaId: string, fecha: string, cambio: { reservas?: number; ventas?: number }): Promise<void>;
  actividad(hoy: string, inicioMes: string): Promise<ActividadEmpresa[]>;
  altasFallidas(desde: Date): Promise<{ id: number; empresa: string | null; creadoEn: Date }[]>;
  auditoria(filtro: FiltroAuditoriaGlobal): Promise<RegistroGlobalGuardado[]>;
  suscripciones(): Promise<SuscripcionGuardada[]>;
  pagos(empresaId: string): Promise<PagoSuscripcion[]>;
  /** Guarda el pago y corre el vencimiento en una transacción que bloquea la empresa. `null` si no existe. */
  registrarPago(pago: PagoNuevo, periodo: (pagadaHasta: string | null) => { desde: string; hasta: string }): Promise<PagoSuscripcion | null>;
  vencenEl(fecha: string): Promise<VencimientoPorAvisar[]>;
  /** Marca el aviso de ese vencimiento; `false` si ya se había enviado. */
  marcarAvisada(empresaId: string, vence: string): Promise<boolean>;
}
