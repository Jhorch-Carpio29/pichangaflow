import type { EstadoTurno } from "@pichangaflow/shared";

/**
 * Cómo se ve cada estado de un turno. En el mapa: verde libre, amarillo en proceso, rojo reservado
 * y gris lo que no se puede usar (RF-RES-02). Los colores del plano llevan texto blanco legible.
 */
export const ESTILO_TURNO: Record<EstadoTurno, { nombre: string; color: string; clases: string }> = {
  disponible: { nombre: "Libre", color: "#15803d", clases: "border-exito/40 bg-exito-suave text-exito hover:border-exito" },
  en_proceso: { nombre: "En proceso", color: "#b45309", clases: "border-aviso/40 bg-aviso-suave text-aviso" },
  reservado: { nombre: "Reservado", color: "#b91c1c", clases: "border-error/30 bg-error-suave text-error" },
  bloqueado: { nombre: "Bloqueado", color: "#6b7a74", clases: "border-borde bg-fondo text-texto-suave" },
  mantenimiento: { nombre: "En mantenimiento", color: "#6b7a74", clases: "border-borde bg-fondo text-texto-suave" },
  sin_precio: { nombre: "No disponible", color: "#6b7a74", clases: "border-borde bg-fondo text-texto-suave" },
};

/** La leyenda del mapa: los grises se agrupan en "No disponible". */
export const LEYENDA: { nombre: string; color: string }[] = [
  { nombre: "Libre", color: ESTILO_TURNO.disponible.color },
  { nombre: "En proceso", color: ESTILO_TURNO.en_proceso.color },
  { nombre: "Reservado", color: ESTILO_TURNO.reservado.color },
  { nombre: "No disponible", color: ESTILO_TURNO.bloqueado.color },
];
