import type { Choque, EstadoEvento, TipoEvento } from "@pichangaflow/shared";

export type CanchaConTarifaDia = { id: string; nombre: string; estado: "activa" | "mantenimiento" | "inactiva"; tarifaDia: number | null };

export type ClienteDeEvento = {
  usuarioId: string | null;
  clienteMostradorId: string | null;
  nombre: string;
  correo: string | null;
};

export type EventoGuardado = {
  id: string;
  tipo: TipoEvento;
  estado: EstadoEvento;
  cliente: ClienteDeEvento;
  contacto: { nombre: string; celular: string };
  primerDia: string;
  ultimoDia: string;
  complejoCompleto: boolean;
  canchas: { id: string; nombre: string; tarifaDia: number }[];
  asistentes: number;
  aforo: number | null;
  comentario: string | null;
  totalCalculado: number;
  total: number;
  motivoAjuste: string | null;
  adelanto: number | null;
  pagado: number;
  motivo: string | null;
  venceEn: Date | null;
  aprobadoEn: Date | null;
  creadoEn: Date;
};

export type NuevoEventoGuardado = Pick<
  EventoGuardado,
  "tipo" | "cliente" | "contacto" | "primerDia" | "ultimoDia" | "complejoCompleto" | "asistentes" | "aforo" | "comentario" | "totalCalculado" | "total" | "motivoAjuste"
> & {
  /** Canchas con la tarifa copiada al pedir; vacía si es el complejo completo. */
  canchas: { id: string; tarifaDia: number }[];
  creadoPor: string;
  /** Si viene, el evento nace aprobado y aparta sus días en la misma transacción. */
  aprobacion?: Aprobacion;
};

export type Aprobacion = {
  usuarioId: string;
  adelanto: number;
  venceEn: Date;
  /** Las canchas cuyos días se apartan (todas las del complejo si es completo). */
  canchaIds: string[];
  inicio: Date;
  fin: Date;
};

export type FiltroEventos = { estado?: EstadoEvento; desde?: string; hasta?: string; usuarioId?: string };

export interface RepositorioEventos {
  canchasConTarifa(): Promise<CanchaConTarifaDia[]>;
  tarifaComplejo(): Promise<number | null>;
  /** `false` si la cancha no existe. */
  fijarTarifaCancha(id: string, tarifaDia: number | null, usuarioId: string): Promise<boolean>;
  fijarTarifaComplejo(tarifaDia: number | null, usuarioId: string): Promise<void>;
  /**
   * Guarda el evento con auditoría. Con `aprobacion`, aparta los días con reservas de origen
   * "evento": si otro los tomó antes, falla con `turno_ocupado` y no queda nada.
   */
  crear(nuevo: NuevoEventoGuardado): Promise<EventoGuardado>;
  buscar(id: string): Promise<EventoGuardado | null>;
  listar(filtro: FiltroEventos): Promise<EventoGuardado[]>;
  /** Reservas activas, otros eventos, días cerrados y bloqueos que impiden apartar esos días. */
  choques(datos: { canchaIds: string[]; inicio: Date; fin: Date; primerDia: string; ultimoDia: string; sinEvento?: string }): Promise<Choque[]>;
  /**
   * Aprueba una solicitud y aparta sus días en la misma transacción (RF-EVE-06). `null` si no existe;
   * `transicion_invalida` si ya no está solicitado; `turno_ocupado` si otro tomó esos días antes.
   */
  aprobar(id: string, aprobacion: Aprobacion): Promise<EventoGuardado | null>;
  /** `null` si no existe; `transicion_invalida` si ya no está solicitado. */
  rechazar(id: string, datos: { motivo: string; usuarioId: string }): Promise<EventoGuardado | null>;
  /** `null` si no existe. Falla con `transicion_invalida` si el evento ya terminó. */
  ajustarTotal(id: string, datos: { total: number; motivo: string; usuarioId: string }): Promise<EventoGuardado | null>;
}
