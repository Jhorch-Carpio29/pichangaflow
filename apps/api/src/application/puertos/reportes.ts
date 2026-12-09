import type { FiltrosClientes, MedioReporte, PaginaClientes } from "@pichangaflow/shared";

/** Origen de un ingreso; las devoluciones van aparte y en negativo. */
export type OrigenMonto = "reservas" | "tienda" | "eventos" | "cochera" | "devoluciones";

/** Rango en instantes: desde el inicio del primer día hasta el inicio del día siguiente al último (hora de Lima). */
export type RangoInstantes = { desde: Date; hasta: Date };

export type FiltrosMonto = { canchaId?: string; medio?: MedioReporte; usuarioId?: string };

/** Lo cobrado, sumado por día de Lima, origen y medio. */
export type MontoDiario = { fecha: string; origen: OrigenMonto; medio: MedioReporte; monto: number };

/** Horas reservadas de una cancha en un día de Lima. */
export type HorasDiarias = { canchaId: string; fecha: string; horas: number };

/** Horas reservadas en una franja: día de la semana (1 lunes … 7 domingo) y hora de Lima. */
export type HorasFranja = { diaSemana: number; hora: number; horas: number };

export type PendientesDelDia = {
  pagosPorVerificar: number;
  stockBajo: { id: string; nombre: string; stock: number; minimo: number }[];
  proximosEventos: { id: string; tipo: string; cliente: string; primerDia: string; ultimoDia: string; estado: string }[];
  turnosAbiertos: { id: string; usuarioNombre: string; abiertoEn: Date }[];
};

export type FiltrosAuditoriaGuardada = { desde?: Date; hasta?: Date; usuarioId?: string; prefijos?: readonly string[]; antesDe?: number; limite: number };

export type RegistroGuardado = { id: number; creadoEn: Date; usuarioId: string; accion: string; antes: unknown; despues: unknown };

/** Lecturas resumidas de la base de la empresa. Nunca escribe. */
export interface RepositorioReportes {
  montosPorDia(rango: RangoInstantes, filtros: FiltrosMonto): Promise<MontoDiario[]>;
  horasPorDia(rango: RangoInstantes, canchaId?: string): Promise<HorasDiarias[]>;
  horasPorFranja(rango: RangoInstantes, canchaId?: string): Promise<HorasFranja[]>;
  rankingCanchas(rango: RangoInstantes, canchaId?: string): Promise<{ id: string; nombre: string; horas: number; monto: number }[]>;
  rankingProductos(rango: RangoInstantes, filtros: Omit<FiltrosMonto, "canchaId">): Promise<{ id: string; nombre: string; unidades: number; monto: number }[]>;
  pendientes(hoy: string, enUnaSemana: string): Promise<PendientesDelDia>;
  clientes(filtros: FiltrosClientes, tamano: number): Promise<PaginaClientes>;
  auditoria(filtros: FiltrosAuditoriaGuardada): Promise<RegistroGuardado[]>;
}
