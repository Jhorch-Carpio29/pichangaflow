import type { EstadoEntrada, ResultadoIngreso } from "@pichangaflow/shared";

export type EntradaGuardada = {
  id: string;
  eventoId: string;
  tipo: string;
  codigo: string;
  estado: EstadoEntrada;
  usadaEn: Date | null;
  motivoAnulacion: string | null;
};

/** Un tipo de entrada con sus conteos: `cantidad` son las generadas (también las anuladas). */
export type TipoConConteo = { nombre: string; cantidad: number; usadas: number; anuladas: number };

/** Lo que vuelve de la puerta: el resultado y, si el código existe, la entrada con su concierto. */
export type IngresoGuardado = {
  resultado: ResultadoIngreso;
  entrada: (EntradaGuardada & { concierto: { clienteNombre: string; primerDia: string } }) | null;
};

export interface RepositorioEntradas {
  /**
   * Bloquea el concierto, comprueba que esté confirmado y que no pase el aforo, y genera entradas con
   * códigos únicos sumándolas a cada tipo, con auditoría (FR-015). Repetir el mismo `id` no genera de nuevo
   * (`nuevo: false`). `null` si el evento no existe.
   */
  generar(eventoId: string, datos: { id: string; tipos: { nombre: string; cantidad: number }[]; usuarioId: string }): Promise<{ nuevo: boolean } | null>;
  /** Las entradas del evento por tipo y código. */
  listar(eventoId: string): Promise<EntradaGuardada[]>;
  /** `null` si no existe; `transicion_invalida` si ya se usó o ya está anulada (FR-017). */
  anular(id: string, datos: { motivo: string; usuarioId: string }): Promise<EntradaGuardada | null>;
  /** Cada tipo del evento con sus generadas, usadas y anuladas. */
  conteo(eventoId: string): Promise<TipoConConteo[]>;
  /**
   * Valida en la puerta y, si puede entrar, la marca usada en una sola operación: de muchas validaciones
   * simultáneas del mismo código solo una sale "valida" (FR-020, SC-003). Cada intento queda registrado.
   */
  validar(codigo: string, datos: { gariteroId: string; hoy: string; eventoEnPuerta: string | null }): Promise<IngresoGuardado>;
}
