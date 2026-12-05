import type { AvisoEnVivo, EstadoReserva } from "@pichangaflow/shared";
import type { ReservaParaTurnos } from "../../domain/complejo/turnos";

/** El cliente de una reserva: con cuenta en línea (`usuarioId`) o registrado en mostrador (sin cuenta, quizá sin correo). */
export type ClienteDeReserva = { usuarioId: string | null; nombre: string; correo: string | null; celular: string | null };

/** Quien separa en línea siempre tiene cuenta y correo. */
export type ClienteEnLinea = { usuarioId: string; nombre: string; correo: string; celular: string | null };

export type PagoGuardado = {
  medio: "yape" | "plin" | "efectivo" | "culqi";
  monto: number;
  capturaClave: string | null;
  numeroOperacion: string | null;
  estado: "por_verificar" | "confirmado" | "rechazado";
  verificadoPor: string | null;
  verificadoEn: Date | null;
  creadoEn: Date;
};

export type ReservaGuardada = {
  id: string;
  canchaId: string;
  inicio: Date;
  fin: Date;
  turnos: number;
  monto: number;
  estado: EstadoReserva;
  venceEn: Date | null;
  cliente: ClienteDeReserva;
  motivo: string | null;
  reprogramada: boolean;
  diferenciaPorCobrar: number;
  creadaEn: Date;
  /** El último pago registrado, si hay. */
  pago: PagoGuardado | null;
};

export type NuevaReservaGuardada = {
  canchaId: string;
  inicio: Date;
  fin: Date;
  turnos: number;
  monto: number;
  venceEn: Date;
  cliente: ClienteEnLinea;
};

/** Una reserva que se cobra en caja: nace pagada y con su movimiento en el turno de quien cobra. */
export type ReservaMostradorGuardada = {
  /** Lo genera el navegador: repetir el cobro con el mismo id devuelve la misma reserva. */
  id: string;
  canchaId: string;
  inicio: Date;
  fin: Date;
  turnos: number;
  monto: number;
  cliente: { clienteMostradorId: string; nombre: string; correo: string | null; celular: string };
  cobro: { usuarioId: string; medio: "efectivo" | "yape" | "plin"; numeroOperacion: string | null };
};

/** Reservas de una empresa, en su base. La base es la verdad final contra la sobreventa (EXCLUDE). */
export interface RepositorioReservas {
  /** Reservas que ocupan horario en el rango: separadas vigentes, por verificar y pagadas. */
  activasEntre(desde: Date, hasta: Date): Promise<ReservaParaTurnos[]>;
  /**
   * Vence las separaciones pasadas de esa cancha y guarda la nueva, todo en una transacción.
   * Lanza `ErrorDeNegocio` con `turno_ocupado` si otra reserva activa se cruza.
   */
  separar(nueva: NuevaReservaGuardada): Promise<ReservaGuardada>;
  /**
   * En una transacción: bloquea el turno de caja abierto de quien cobra, guarda la reserva pagada,
   * su pago confirmado y el movimiento de caja. Si el id ya existe, devuelve esa reserva sin cobrar otra vez.
   * Lanza `sin_turno_caja` sin turno abierto y `turno_ocupado` si otra reserva activa se cruza.
   */
  reservarEnMostrador(nueva: ReservaMostradorGuardada): Promise<{ reserva: ReservaGuardada; nueva: boolean }>;
  buscar(id: string): Promise<ReservaGuardada | null>;
  deUsuario(usuarioId: string): Promise<ReservaGuardada[]>;
  separadasVigentesDe(usuarioId: string): Promise<number>;
  /** Pasa a `por_verificar` solo si sigue separada y vigente. Devuelve la reserva o `null`. */
  registrarCaptura(id: string, pago: Pick<PagoGuardado, "medio" | "monto" | "capturaClave" | "numeroOperacion">, usuarioId: string): Promise<ReservaGuardada | null>;
  porVerificar(): Promise<ReservaGuardada[]>;
  /** Confirma (`pagada`) o rechaza (`cancelada`) solo si sigue `por_verificar`; si no, `null`. */
  decidir(id: string, decision: { estado: "pagada" | "cancelada"; usuarioId: string; motivo: string | null }): Promise<ReservaGuardada | null>;
  /** Cancela una reserva activa; si hay monto de devolución, la deja pendiente. */
  cancelar(id: string, datos: { usuarioId: string; motivo: string; devolucion: number | null }): Promise<ReservaGuardada | null>;
  /** Mueve una reserva pagada a otro horario una sola vez. Lanza `turno_ocupado` si se cruza. */
  reprogramar(id: string, datos: { canchaId: string; inicio: Date; fin: Date; diferencia: number; usuarioId: string }): Promise<ReservaGuardada | null>;
  /** Vence todas las separaciones pasadas. Devuelve cuáles, para avisar en vivo. */
  vencerSeparaciones(): Promise<{ id: string; inicio: Date }[]>;
  /** Reservas activas que tocan el rango, con su cliente (agenda del cajero). */
  delRango(desde: Date, hasta: Date): Promise<ReservaGuardada[]>;
}

/** Primer candado contra la sobreventa (Redis `SET NX`). Si no responde, deja pasar: la base decide. */
export interface CandadoHorarios {
  tomar(clave: string, duenio: string, segundos: number): Promise<boolean>;
  soltar(clave: string, duenio: string): Promise<void>;
}

/** Caché corta de la disponibilidad pública de un día. */
export interface CacheDisponibilidad {
  leer(empresaId: string, fecha: string): Promise<unknown>;
  guardar(empresaId: string, fecha: string, valor: unknown): Promise<void>;
  olvidar(empresaId: string, fechas: readonly string[]): Promise<void>;
}

/** Sala en vivo de cada empresa (Durable Object). Los avisos nunca llevan datos personales. */
export interface SalaEnVivo {
  avisar(empresaId: string, aviso: AvisoEnVivo): Promise<void>;
  /** Pasa la conexión WebSocket del navegador a la sala de la empresa. */
  conectar(empresaId: string, peticion: Request): Promise<Response>;
}
