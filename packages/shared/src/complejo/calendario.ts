import { z } from "zod";

const esquemaFecha = z.iso.date("Indica la fecha como AAAA-MM-DD.");

const esquemaMotivo = z.string().trim().min(3, "Escribe el motivo (al menos 3 caracteres).").max(120, "Usa como máximo 120 caracteres.");

/** Un feriado nacional y si el complejo abre ese día (con precio de feriado) o cierra. */
export const esquemaFeriado = z.object({ fecha: esquemaFecha, nombre: z.string(), abre: z.boolean() });

export const esquemaCierre = z.object({ fecha: esquemaFecha, motivo: esquemaMotivo });

/** Feriados y cierres propios de un año. */
export const esquemaCalendario = z.object({
  anio: z.number().int(),
  feriados: z.array(esquemaFeriado),
  cierres: z.array(esquemaCierre),
});

export const esquemaCambioFeriado = z.object({ abre: z.boolean() });

/**
 * Inicio y fin con su desfase de Lima, por ejemplo "2026-12-07T14:00:00-05:00".
 * `canchaId` nulo bloquea todo el complejo.
 */
export const esquemaNuevoBloqueo = z
  .object({
    canchaId: z.uuid().nullable(),
    inicio: z.iso.datetime({ offset: true, message: "Indica el inicio." }),
    fin: z.iso.datetime({ offset: true, message: "Indica el fin." }),
    motivo: esquemaMotivo,
  })
  .refine((bloqueo) => new Date(bloqueo.fin) > new Date(bloqueo.inicio), { message: "El fin debe ser después del inicio.", path: ["fin"] });

export const esquemaBloqueo = z.object({
  id: z.uuid(),
  canchaId: z.uuid().nullable(),
  inicio: z.string(),
  fin: z.string(),
  motivo: z.string(),
});

export type Feriado = z.infer<typeof esquemaFeriado>;
export type Cierre = z.infer<typeof esquemaCierre>;
export type Calendario = z.infer<typeof esquemaCalendario>;
export type NuevoBloqueo = z.infer<typeof esquemaNuevoBloqueo>;
export type Bloqueo = z.infer<typeof esquemaBloqueo>;
