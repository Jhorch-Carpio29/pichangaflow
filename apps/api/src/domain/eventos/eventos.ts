import { diasDelEvento, type EstadoEvento, type TipoEvento } from "@pichangaflow/shared";
import { DESFASE_LIMA, hoyEnLima, sumarDias } from "../complejo/turnos";
import { ErrorDeNegocio } from "../errores";

const HORA = 60 * 60 * 1000;
const DIA = 24 * HORA;

/** Desde cada estado, a cuáles se puede pasar (requisitos-funcionales.md, estados de un evento). */
const TRANSICIONES: Record<EstadoEvento, readonly EstadoEvento[]> = {
  solicitado: ["aprobado", "rechazado"],
  aprobado: ["confirmado", "cancelado"],
  confirmado: ["finalizado", "cancelado"],
  finalizado: [],
  rechazado: [],
  cancelado: [],
};

export function validarTransicionEvento(actual: EstadoEvento, nuevo: EstadoEvento): void {
  if (!TRANSICIONES[actual].includes(nuevo)) {
    throw new ErrorDeNegocio("transicion_invalida", "Este evento ya no se puede cambiar así.");
  }
}

/** Estados en los que el evento aparta sus días. */
export const ESTADOS_QUE_APARTAN: readonly EstadoEvento[] = ["aprobado", "confirmado"];

/** Estados en los que se le puede cobrar. */
export const ESTADOS_QUE_COBRAN: readonly EstadoEvento[] = ["aprobado", "confirmado"];

/**
 * El cliente pide desde mañana; el admin puede registrar desde hoy. Así el personal tiene tiempo
 * de reprogramar las reservas que chocan.
 */
export function validarDias(primerDia: string, ahora: Date, desdeElPanel: boolean): void {
  const hoy = hoyEnLima(ahora);
  if (desdeElPanel ? primerDia < hoy : primerDia <= hoy) {
    throw new ErrorDeNegocio("datos_invalidos", desdeElPanel ? "El evento no puede empezar en un día que ya pasó." : "Pide el evento desde mañana en adelante.");
  }
}

export type EspacioConTarifa = { tarifaDia: number | null };

/**
 * Total = días × tarifa por día de los espacios: la del complejo completo o la suma de las canchas.
 * Si un espacio aún no tiene tarifa por día, el total queda por definir (`null`) y lo fija el admin.
 */
export function calcularTotal(datos: { primerDia: string; ultimoDia: string; complejoCompleto: boolean; tarifaComplejo: number | null; canchas: readonly EspacioConTarifa[] }): number | null {
  const dias = diasDelEvento(datos.primerDia, datos.ultimoDia);
  if (datos.complejoCompleto) return datos.tarifaComplejo === null ? null : dias * datos.tarifaComplejo;
  if (datos.canchas.length === 0) throw new ErrorDeNegocio("datos_invalidos", "Elige al menos una cancha.");
  if (datos.canchas.some((cancha) => cancha.tarifaDia === null)) return null;
  return dias * datos.canchas.reduce((suma, cancha) => suma + (cancha.tarifaDia ?? 0), 0);
}

/** Sin total no hay adelanto que cobrar: primero se acuerda el precio. */
export function exigirTotal(total: number): void {
  if (total <= 0) throw new ErrorDeNegocio("accion_no_permitida", "Fija el total del evento antes de aprobarlo: usa Ajustar total.");
}

/** Un total distinto del calculado necesita motivo (RF-EVE-04). */
export function validarAjuste(totalCalculado: number, total: number | undefined, motivo: string | undefined): void {
  if (total !== undefined && total !== totalCalculado && !motivo) {
    throw new ErrorDeNegocio("datos_invalidos", "Escribe el motivo del cambio de total.");
  }
}

export function validarAforo(tipo: TipoEvento, aforo: number | null | undefined): void {
  if ((tipo === "concierto") !== (aforo != null)) throw new ErrorDeNegocio("datos_invalidos", "El aforo se indica solo en los conciertos.");
}

/** Adelanto = porcentaje de la política sobre el total, redondeado hacia arriba al céntimo. */
export function calcularAdelanto(total: number, porcentaje: number): number {
  return Math.ceil((total * porcentaje) / 100);
}

/** El adelanto vence a los días de la política, contados desde la aprobación. */
export function venceAdelanto(aprobadoEn: Date, plazoDias: number): Date {
  return new Date(aprobadoEn.getTime() + plazoDias * DIA);
}

/** Inicio y fin (exclusivo) de los días del evento en hora de Lima. */
export function rangoDelEvento(primerDia: string, ultimoDia: string): { inicio: Date; fin: Date } {
  return { inicio: new Date(`${primerDia}T00:00:00${DESFASE_LIMA}`), fin: new Date(`${sumarDias(ultimoDia, 1)}T00:00:00${DESFASE_LIMA}`) };
}

/**
 * Lo que se devuelve al cancelar: todo si faltan más horas que el plazo de la política (o si el
 * complejo decide devolver todo); si no, solo lo pagado por encima del adelanto.
 */
export function montoADevolver(datos: { pagado: number; adelanto: number | null; inicio: Date; ahora: Date; cancelacionHoras: number; devolverTodo: boolean }): number {
  const aTiempo = datos.inicio.getTime() - datos.ahora.getTime() > datos.cancelacionHoras * HORA;
  if (datos.devolverTodo || aTiempo) return datos.pagado;
  return Math.max(0, datos.pagado - (datos.adelanto ?? 0));
}

/** Un cobro nunca pasa el saldo. */
export function validarPago(estado: EstadoEvento, total: number, pagado: number, monto: number): void {
  if (!ESTADOS_QUE_COBRAN.includes(estado)) throw new ErrorDeNegocio("accion_no_permitida", "Este evento ya no recibe pagos.");
  if (monto > total - pagado) throw new ErrorDeNegocio("accion_no_permitida", "El monto pasa el saldo del evento.");
}
