import { NOMBRE_ELIMINADO } from "@pichangaflow/shared";

/** El correo que queda en una cuenta eliminada: único, imposible de usar y sin el correo real. */
export function correoEliminado(usuarioId: string): string {
  return `eliminado-${usuarioId}@pichangaflow.invalid`;
}

export { NOMBRE_ELIMINADO };

/** Estados que impiden eliminar la cuenta si están a futuro (FR-011). */
export const RESERVAS_ACTIVAS = ["separada", "por_verificar", "pagada"] as const;
export const EVENTOS_ACTIVOS = ["solicitado", "aprobado", "confirmado"] as const;
