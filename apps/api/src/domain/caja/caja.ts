import { formatearSoles, type MedioCaja, type PorMedio } from "@pichangaflow/shared";
import { ErrorDeNegocio } from "../errores";

const MINUTO = 60 * 1000;

/** Minutos desde el inicio de una reserva pagada para marcar que el cliente no llegó (RF-CAJ-09). */
export const MINUTOS_INASISTENCIA = 15;

/** Horas tras las que un turno abierto se resalta al admin: se olvidó de cerrarlo. */
export const HORAS_TURNO_LARGO = 16;

export const SIN_TURNO = "Abre tu turno de caja para poder cobrar.";

export const ceroPorMedio = (): PorMedio => ({ efectivo: 0, yape: 0, plin: 0 });

/**
 * Lo que debería haber en caja: el efectivo inicial más la suma de los movimientos, por medio.
 * Los movimientos traen su signo (+ entra, − sale), así que basta sumarlos (principio V).
 */
export function calcularEsperado(inicial: number, movimientos: readonly { medio: MedioCaja; monto: number }[]): PorMedio {
  const esperado = { ...ceroPorMedio(), efectivo: inicial };
  for (const { medio, monto } of movimientos) esperado[medio] += monto;
  return esperado;
}

/** Contado menos esperado, por medio: negativo falta, positivo sobra. */
export function calcularDiferencia(contado: PorMedio, esperado: PorMedio): PorMedio {
  return { efectivo: contado.efectivo - esperado.efectivo, yape: contado.yape - esperado.yape, plin: contado.plin - esperado.plin };
}

/** Un egreso no puede dejar la caja con menos efectivo del que tiene. */
export function validarEgreso(monto: number, efectivoEsperado: number): void {
  if (monto > efectivoEsperado) {
    throw new ErrorDeNegocio("accion_no_permitida", `En caja solo hay ${formatearSoles(efectivoEsperado)} en efectivo.`);
  }
}

/**
 * El vuelto de un cobro. En efectivo, lo recibido debe cubrir el total; en Yape o Plin no hay vuelto.
 * Devuelve `null` cuando no corresponde.
 */
export function calcularVuelto(total: number, medio: MedioCaja, recibido: number | null | undefined): number | null {
  if (medio !== "efectivo") return null;
  const pagado = recibido ?? total;
  if (pagado < total) throw new ErrorDeNegocio("datos_invalidos", `Lo recibido no alcanza: el total es ${formatearSoles(total)}.`);
  return pagado - total;
}

/** Se puede marcar la inasistencia desde 15 minutos después del inicio. */
export function validarInasistencia(inicio: Date, ahora: Date): void {
  const desde = new Date(inicio.getTime() + MINUTOS_INASISTENCIA * MINUTO);
  if (ahora < desde) {
    const faltan = Math.ceil((desde.getTime() - ahora.getTime()) / MINUTO);
    throw new ErrorDeNegocio("accion_no_permitida", `Espera ${faltan} min más: la inasistencia se marca ${MINUTOS_INASISTENCIA} minutos después del inicio.`);
  }
}

/** El turno lleva abierto más de lo normal (se resalta al admin). */
export function esTurnoLargo(abiertoEn: Date, ahora: Date): boolean {
  return ahora.getTime() - abiertoEn.getTime() > HORAS_TURNO_LARGO * 60 * MINUTO;
}
