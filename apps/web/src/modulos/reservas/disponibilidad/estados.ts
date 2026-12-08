import type { Disponibilidad, EstadoTurno, Turno } from "@pichangaflow/shared";

/** Lo que ve la persona: el estado del turno, más si ya pasó o aún no se puede separar. */
export type EstadoVisible = EstadoTurno | "pasado" | "fuera_de_plazo";

/**
 * Un turno libre que ya empezó se ve "Ya pasó"; uno libre fuera de la anticipación de la política,
 * "Fuera de plazo". Así el verde significa siempre "lo puedes separar ahora".
 */
export function estadoVisible(turno: Turno, dia: Pick<Disponibilidad, "seVendeEnLinea" | "separableDesde" | "separableHasta">, ahora = Date.now()): EstadoVisible {
  if (turno.estado !== "disponible") return turno.estado;
  const inicio = new Date(turno.inicio).getTime();
  if (inicio <= ahora) return "pasado";
  if (dia.seVendeEnLinea && (inicio < new Date(dia.separableDesde).getTime() || inicio > new Date(dia.separableHasta).getTime())) return "fuera_de_plazo";
  return "disponible";
}

/**
 * En caja no rige la anticipación mínima y se puede vender el turno que ya empezó (llegó el grupo):
 * solo queda fuera el que ya terminó o el que pasa la anticipación máxima.
 */
export function estadoEnMostrador(turno: Turno, dia: Pick<Disponibilidad, "separableHasta">, ahora = Date.now()): EstadoVisible {
  if (turno.estado !== "disponible") return turno.estado;
  if (new Date(turno.fin).getTime() <= ahora) return "pasado";
  if (new Date(turno.inicio).getTime() > new Date(dia.separableHasta).getTime()) return "fuera_de_plazo";
  return "disponible";
}

/**
 * Cómo se ve cada estado de un turno. En el mapa: verde libre, amarillo en proceso, rojo reservado,
 * morado los días de un evento y gris lo que no se puede usar (RF-RES-02). Los colores del plano llevan texto blanco legible.
 */
export const ESTILO_TURNO: Record<EstadoVisible, { nombre: string; color: string; clases: string }> = {
  disponible: { nombre: "Libre", color: "#15803d", clases: "border-exito/40 bg-exito-suave text-exito hover:border-exito" },
  en_proceso: { nombre: "En proceso", color: "#b45309", clases: "border-aviso/40 bg-aviso-suave text-aviso" },
  reservado: { nombre: "Reservado", color: "#b91c1c", clases: "border-error/30 bg-error-suave text-error" },
  evento: { nombre: "Evento", color: "#6b21a8", clases: "border-evento/30 bg-evento-suave text-evento" },
  bloqueado: { nombre: "Bloqueado", color: "#6b7a74", clases: "border-borde bg-fondo text-texto-suave" },
  mantenimiento: { nombre: "En mantenimiento", color: "#6b7a74", clases: "border-borde bg-fondo text-texto-suave" },
  sin_precio: { nombre: "No disponible", color: "#6b7a74", clases: "border-borde bg-fondo text-texto-suave" },
  pasado: { nombre: "Ya pasó", color: "#6b7a74", clases: "border-borde bg-fondo text-texto-suave" },
  fuera_de_plazo: { nombre: "Fuera de plazo", color: "#6b7a74", clases: "border-borde bg-fondo text-texto-suave" },
};

/** La leyenda del mapa: los grises se agrupan en "No disponible". */
export const LEYENDA: { nombre: string; color: string }[] = [
  { nombre: "Libre", color: ESTILO_TURNO.disponible.color },
  { nombre: "En proceso", color: ESTILO_TURNO.en_proceso.color },
  { nombre: "Reservado", color: ESTILO_TURNO.reservado.color },
  { nombre: "Evento", color: ESTILO_TURNO.evento.color },
  { nombre: "No disponible", color: ESTILO_TURNO.bloqueado.color },
];
