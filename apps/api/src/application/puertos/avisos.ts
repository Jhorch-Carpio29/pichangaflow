import type { RolAviso, TipoAviso } from "@pichangaflow/shared";
import type { DestinoAviso } from "../../domain/avisos/avisos";

export type NuevoAviso = { destino: DestinoAviso; tipo: TipoAviso; texto: string; enlace: string };

export type AvisoGuardado = { id: number; tipo: TipoAviso; texto: string; enlace: string; creadoEn: Date; leido: boolean };

/** Quién mira la campana: su id y los roles de aviso que le tocan. */
export type Lector = { usuarioId: string; roles: RolAviso[] };

/** Turno pagado al que le toca recordatorio; ya quedó marcado al devolverse. */
export type PorRecordar = { reservaId: string; usuarioId: string | null; correo: string; nombre: string; cancha: string; inicio: Date; fin: Date };

export interface RepositorioAvisos {
  crear(aviso: NuevoAviso): Promise<void>;
  /** Del más nuevo al más viejo, por cursor. */
  listar(lector: Lector, filtros: { antesDe?: number; limite: number }): Promise<AvisoGuardado[]>;
  /** Cuenta hasta `maximo` sin leer. */
  contarSinLeer(lector: Lector, maximo: number): Promise<number>;
  /** Solo marca un aviso que la persona puede ver. */
  marcarLeido(lector: Lector, id: number): Promise<void>;
  marcarTodo(lector: Lector, hasta: Date): Promise<void>;
  /** Marca y devuelve, en una sola sentencia, los turnos a recordar: dos ejecuciones nunca devuelven el mismo. */
  tomarPorRecordar(desde: Date, hasta: Date): Promise<PorRecordar[]>;
  borrarAntesDe(fecha: Date): Promise<number>;
}
