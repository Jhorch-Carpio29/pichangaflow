import { z } from "zod";
import { esquemaDiaTurnos } from "../complejo/horario";

export const ESTADOS_RESERVA = {
  separada: "Separada",
  por_verificar: "Por verificar",
  pagada: "Pagada",
  vencida: "Vencida",
  cancelada: "Cancelada",
} as const;

export type EstadoReserva = keyof typeof ESTADOS_RESERVA;

/** Los estados que ocupan el horario. Los demás lo liberan. */
export const ESTADOS_ACTIVOS = ["separada", "por_verificar", "pagada"] as const satisfies readonly EstadoReserva[];

/** Límites para que nadie acapare turnos. */
export const LIMITES_RESERVA = { turnosSeguidos: 4, separacionesALaVez: 2, pesoCaptura: 5 * 1024 * 1024 } as const;

export const esquemaEstadoReserva = z.enum(Object.keys(ESTADOS_RESERVA) as [EstadoReserva, ...EstadoReserva[]]);

/** Lo que pide el cliente al separar: la cancha, el primer turno y cuántos seguidos. */
export const esquemaNuevaReserva = z.object({
  canchaId: z.uuid("Elige una cancha."),
  inicio: z.iso.datetime({ offset: true, message: "Elige un turno." }),
  turnos: z.coerce
    .number()
    .int()
    .min(1, "Elige al menos un turno.")
    .max(LIMITES_RESERVA.turnosSeguidos, `Puedes separar hasta ${LIMITES_RESERVA.turnosSeguidos} turnos seguidos.`),
});

/** La disponibilidad de un día tal como la ve el público: turnos y desde cuándo hasta cuándo se puede separar. */
export const esquemaDisponibilidad = esquemaDiaTurnos.extend({
  /** Falso si el complejo no tiene Yape ni Plin activos: se reserva por WhatsApp. */
  seVendeEnLinea: z.boolean(),
  whatsapp: z.string().nullable(),
  /** Solo se pueden separar turnos que empiezan entre estas dos fechas (anticipación de la política). */
  separableDesde: z.string(),
  separableHasta: z.string(),
});

/** Aviso en vivo: nunca lleva datos personales, solo qué recargar. */
export const esquemaAvisoEnVivo = z.object({
  tipo: z.enum(["disponibilidad", "pagos", "reserva"]),
  fecha: z.iso.date().optional(),
  reservaId: z.uuid().optional(),
});

export type NuevaReserva = z.infer<typeof esquemaNuevaReserva>;
export type Disponibilidad = z.infer<typeof esquemaDisponibilidad>;
export type AvisoEnVivo = z.infer<typeof esquemaAvisoEnVivo>;
