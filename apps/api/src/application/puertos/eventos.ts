import type { Choque, EstadoEvento, MedioCaja, TipoEvento } from "@pichangaflow/shared";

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
  canchas: { id: string; nombre: string; tarifaDia: number | null }[];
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
  canchas: { id: string; tarifaDia: number | null }[];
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

export type PagoEventoGuardado = {
  id: string;
  eventoId: string;
  monto: number;
  medio: MedioCaja;
  recibido: number | null;
  numeroOperacion: string | null;
  creadoPor: string;
  creadoEn: Date;
};

export type NuevoPagoEvento = Omit<PagoEventoGuardado, "eventoId" | "creadoEn">;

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
  /**
   * Cobra en el turno abierto de quien cobra: el pago, su movimiento de caja y lo pagado, en una transacción.
   * Con el adelanto completo el evento pasa a confirmado (RF-EVE-07). Repetir el mismo `id` devuelve el
   * mismo pago (`nuevo: false`). `null` si el evento no existe; `sin_turno_caja` sin turno abierto.
   */
  pagar(id: string, pago: NuevoPagoEvento): Promise<{ evento: EventoGuardado; pago: PagoEventoGuardado; nuevo: boolean } | null>;
  pagos(eventoId: string): Promise<PagoEventoGuardado[]>;
  pago(id: string): Promise<PagoEventoGuardado | null>;
  /**
   * Cancela, libera sus días y deja la devolución pendiente que calcule `devolucion` con el evento ya
   * bloqueado (RF-EVE-10). `null` si no existe; `transicion_invalida` si ya no se puede cancelar.
   */
  cancelar(id: string, datos: { motivo: string; usuarioId: string; devolucion: (evento: EventoGuardado) => number }): Promise<{ evento: EventoGuardado; devolucion: number } | null>;
  /** Cancela los aprobados cuyo adelanto venció sin pagarse completo; lo pagado queda por devolver (RF-EVE-08). */
  vencer(): Promise<EventoGuardado[]>;
  /** Pasa a finalizados los confirmados cuyo último día es anterior a `hoy` ("AAAA-MM-DD"). */
  finalizar(hoy: string): Promise<EventoGuardado[]>;
  /** `null` si no existe. Falla con `transicion_invalida` si el evento ya terminó. */
  ajustarTotal(id: string, datos: { total: number; motivo: string; usuarioId: string }): Promise<EventoGuardado | null>;
}
