import { LIMITES_RESERVA, type EstadoReserva, type Politicas, type Turno } from "@pichangaflow/shared";
import { ErrorDeNegocio } from "../errores";

const HORA = 60 * 60 * 1000;
const DIA = 24 * HORA;

/** Desde cada estado, a cuáles se puede pasar (ver data-model.md). Vencida y cancelada son finales. */
const TRANSICIONES: Record<EstadoReserva, readonly EstadoReserva[]> = {
  separada: ["por_verificar", "vencida", "cancelada"],
  por_verificar: ["pagada", "cancelada"],
  pagada: ["cancelada", "no_se_presento"],
  vencida: [],
  cancelada: [],
  no_se_presento: [],
};

/** Minutos desde el inicio de una reserva pagada para poder marcar que el cliente no llegó. */
export const ESPERA_INASISTENCIA_MIN = 15;

/** Se puede marcar inasistencia si la reserva está pagada y ya pasaron 15 minutos de su inicio. */
export function puedeMarcarInasistencia(reserva: { estado: EstadoReserva; inicio: Date }, ahora: Date): boolean {
  return reserva.estado === "pagada" && ahora.getTime() - reserva.inicio.getTime() >= ESPERA_INASISTENCIA_MIN * 60 * 1000;
}

export function validarInasistencia(reserva: { estado: EstadoReserva; inicio: Date }, ahora: Date): void {
  if (reserva.estado !== "pagada") throw new ErrorDeNegocio("accion_no_permitida", "Solo se marca la inasistencia de una reserva pagada.");
  if (!puedeMarcarInasistencia(reserva, ahora)) {
    throw new ErrorDeNegocio("accion_no_permitida", `Espera ${ESPERA_INASISTENCIA_MIN} minutos desde el inicio del turno para marcar la inasistencia.`);
  }
}

export function validarTransicion(actual: EstadoReserva, nuevo: EstadoReserva): void {
  if (!TRANSICIONES[actual].includes(nuevo)) {
    throw new ErrorDeNegocio("transicion_invalida", "Esta reserva ya no se puede cambiar así.");
  }
}

/** Desde y hasta cuándo puede empezar un turno para poder separarlo (anticipación de la política). */
export function rangoSeparable(ahora: Date, politicas: Pick<Politicas, "anticipacionMinHoras" | "anticipacionMaxDias">) {
  return {
    desde: new Date(ahora.getTime() + politicas.anticipacionMinHoras * HORA),
    hasta: new Date(ahora.getTime() + politicas.anticipacionMaxDias * DIA),
  };
}

export type TurnosElegidos = { inicio: string; fin: string; monto: number };

/**
 * Toma `cantidad` turnos seguidos de una cancha desde `inicio`. Todos deben estar libres, tener
 * precio y estar pegados (cada uno empieza cuando termina el anterior). El monto es la suma.
 */
export function elegirTurnosSeguidos(turnosDeLaCancha: readonly Turno[], inicio: string, cantidad: number): TurnosElegidos {
  if (cantidad < 1 || cantidad > LIMITES_RESERVA.turnosSeguidos) {
    throw new ErrorDeNegocio("datos_invalidos", `Puedes separar de 1 a ${LIMITES_RESERVA.turnosSeguidos} turnos seguidos.`);
  }

  const ordenados = [...turnosDeLaCancha].sort((a, b) => a.inicio.localeCompare(b.inicio));
  const desde = ordenados.findIndex((turno) => new Date(turno.inicio).getTime() === new Date(inicio).getTime());
  const elegidos = desde < 0 ? [] : ordenados.slice(desde, desde + cantidad);

  if (elegidos.length < cantidad) throw new ErrorDeNegocio("turno_ocupado", "Ese horario no está disponible. Elige otro turno.");

  for (const [indice, turno] of elegidos.entries()) {
    const anterior = elegidos[indice - 1];
    if (anterior && anterior.fin !== turno.inicio) throw new ErrorDeNegocio("datos_invalidos", "Los turnos deben ser seguidos.");
    if (turno.estado !== "disponible" || turno.precio === null) {
      throw new ErrorDeNegocio("turno_ocupado", "Uno de los turnos ya no está libre. Elige otro horario.");
    }
  }

  const primero = elegidos[0] as Turno;
  const ultimo = elegidos.at(-1) as Turno;
  return { inicio: primero.inicio, fin: ultimo.fin, monto: elegidos.reduce((suma, turno) => suma + (turno.precio ?? 0), 0) };
}

/** Un turno solo se separa si empieza dentro de la anticipación permitida. */
export function validarAnticipacion(inicio: Date, ahora: Date, politicas: Pick<Politicas, "anticipacionMinHoras" | "anticipacionMaxDias">): void {
  const { desde, hasta } = rangoSeparable(ahora, politicas);

  if (inicio < desde) throw new ErrorDeNegocio("datos_invalidos", "Ese turno ya no se puede separar: empieza muy pronto.");
  if (inicio > hasta) throw new ErrorDeNegocio("datos_invalidos", `Solo se puede reservar hasta ${politicas.anticipacionMaxDias} días antes.`);
}

/** Cada cliente puede tener pocas reservas separadas a la vez, para que nadie acapare turnos. */
export function validarLimiteSeparaciones(separadasVigentes: number): void {
  if (separadasVigentes >= LIMITES_RESERVA.separacionesALaVez) {
    throw new ErrorDeNegocio("limite_alcanzado", `Ya tienes ${LIMITES_RESERVA.separacionesALaVez} reservas por pagar. Paga o cancela una para separar otra.`);
  }
}

/** Hasta cuándo queda separado el turno mientras el cliente paga. */
export function venceEn(ahora: Date, separacionMin: number): Date {
  return new Date(ahora.getTime() + separacionMin * 60 * 1000);
}

/** Cancelar con devolución solo si faltan al menos las horas del plazo de la política. */
export function correspondeDevolucion(inicio: Date, ahora: Date, cancelacionHoras: number): boolean {
  return inicio.getTime() - ahora.getTime() >= cancelacionHoras * HORA;
}

/** Se reprograma una sola vez, una reserva pagada, dentro del plazo de la política. */
export function validarReprogramacion(
  reserva: { estado: EstadoReserva; reprogramada: boolean; inicio: Date },
  ahora: Date,
  cancelacionHoras: number,
): void {
  if (reserva.estado !== "pagada") throw new ErrorDeNegocio("accion_no_permitida", "Solo se reprograman reservas pagadas.");
  if (reserva.reprogramada) throw new ErrorDeNegocio("accion_no_permitida", "Esta reserva ya se reprogramó una vez.");
  if (!correspondeDevolucion(reserva.inicio, ahora, cancelacionHoras)) {
    throw new ErrorDeNegocio("accion_no_permitida", `Solo se puede reprogramar hasta ${cancelacionHoras} horas antes del turno.`);
  }
}
