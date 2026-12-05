import type { MedioCaja, PorMedio, TipoMovimiento } from "@pichangaflow/shared";

export type TurnoGuardado = {
  id: string;
  usuarioId: string;
  usuarioNombre: string;
  inicial: number;
  estado: "abierto" | "cerrado";
  abiertoEn: Date;
  cerradoEn: Date | null;
  /** Suma de los movimientos por medio (sin el inicial). */
  sumas: PorMedio;
  movimientos: number;
  /** Fijados al cerrar. */
  esperado: PorMedio | null;
  contado: PorMedio | null;
};

export type MovimientoGuardado = {
  id: string;
  tipo: TipoMovimiento;
  medio: MedioCaja;
  /** Con signo: + entra, − sale. */
  monto: number;
  motivo: string | null;
  numeroOperacion: string | null;
  creadoPor: string;
  creadoEn: Date;
};

export type NuevoMovimientoGuardado = Pick<MovimientoGuardado, "tipo" | "medio" | "monto" | "motivo" | "numeroOperacion"> & {
  creadoPor: string;
  reservaId?: string;
  ventaId?: string;
  devolucionId?: string;
};

export type TurnoConMovimientos = { turno: TurnoGuardado; movimientos: MovimientoGuardado[] };

/** Lo que se puede hacer con el turno abierto mientras está bloqueado (nadie más cobra en medio). */
export interface OperacionesTurno {
  agregarMovimiento(movimiento: NuevoMovimientoGuardado): Promise<MovimientoGuardado>;
  cerrar(datos: { esperado: PorMedio; contado: PorMedio }): Promise<void>;
  /** Queda en la auditoría de la empresa, en la misma transacción (principio V). */
  auditar(cambio: { usuarioId: string; accion: string; antes?: unknown; despues?: unknown }): Promise<void>;
}

export interface RepositorioCaja {
  /** Abre un turno. Si la persona ya tiene uno abierto, falla con `caja_abierta`. */
  abrir(datos: { usuarioId: string; usuarioNombre: string; inicial: number }): Promise<TurnoGuardado>;
  /**
   * Bloquea el turno abierto de la persona y corre el trabajo en una sola transacción.
   * Sin turno abierto, falla con `sin_turno_caja`.
   */
  enTurnoAbierto<Resultado>(usuarioId: string, trabajo: (actual: TurnoConMovimientos, operaciones: OperacionesTurno) => Promise<Resultado>): Promise<Resultado>;
  turnoAbierto(usuarioId: string): Promise<TurnoConMovimientos | null>;
  /** Turnos abiertos en el rango, del más reciente al más antiguo; de una persona o de todas. */
  listar(filtro: { usuarioId?: string; desde: Date; hasta: Date }): Promise<TurnoGuardado[]>;
  detalle(id: string): Promise<TurnoConMovimientos | null>;
}
