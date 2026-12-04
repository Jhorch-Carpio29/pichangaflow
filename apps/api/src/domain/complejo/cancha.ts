import type { EstadoCancha, Posicion } from "@pichangaflow/shared";
import { ErrorDeNegocio } from "../errores";

/** Desde cada estado, a cuáles se puede pasar. Una cancha nunca se borra: se desactiva. */
const TRANSICIONES: Record<EstadoCancha, readonly EstadoCancha[]> = {
  activa: ["mantenimiento", "inactiva"],
  mantenimiento: ["activa", "inactiva"],
  inactiva: ["activa"],
};

export function validarCambioDeEstado(actual: EstadoCancha, nuevo: EstadoCancha): void {
  if (!TRANSICIONES[actual].includes(nuevo)) {
    throw new ErrorDeNegocio("transicion_invalida", "Ese cambio de estado no es posible para esta cancha.");
  }
}

/** Las canchas desactivadas no cuentan para el límite del plan. */
export function ocupaCupo(estado: EstadoCancha): boolean {
  return estado !== "inactiva";
}

export function validarCupo(enUso: number, maximo: number): void {
  if (enUso >= maximo) {
    throw new ErrorDeNegocio("limite_alcanzado", `Tu plan permite hasta ${maximo} canchas. Desactiva una o mejora tu plan para agregar otra.`);
  }
}

const COLUMNAS = 4;

/**
 * Lugar inicial de una cancha nueva en el plano: una cuadrícula de 4 columnas,
 * para que no aparezca encima de otra. Luego el admin la mueve a su lugar real.
 */
export function posicionInicial(cantidadPrevia: number): Posicion {
  const columna = cantidadPrevia % COLUMNAS;
  const fila = Math.floor(cantidadPrevia / COLUMNAS) % 3;
  return { x: 14 + columna * 24, y: 18 + fila * 32, giro: 0 };
}
