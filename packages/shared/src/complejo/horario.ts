import { z } from "zod";

/** Días de la semana según ISO: 1 = lunes … 7 = domingo. */
export const DIAS_SEMANA = { 1: "Lunes", 2: "Martes", 3: "Miércoles", 4: "Jueves", 5: "Viernes", 6: "Sábado", 7: "Domingo" } as const;

export type DiaSemana = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const DURACIONES_TURNO = [60, 90] as const;

const MINUTOS_DIA = 24 * 60;

/** "HH:MM" a minutos desde las 00:00. "24:00" vale 1440 (el final del día). */
export function aMinutos(hora: string): number {
  const [horas = 0, minutos = 0] = hora.split(":").map(Number);
  return horas * 60 + minutos;
}

/** Minutos a "HH:MM", dentro de un día. */
export function aHora(minutos: number): string {
  const enElDia = ((minutos % MINUTOS_DIA) + MINUTOS_DIA) % MINUTOS_DIA;
  return `${String(Math.floor(enElDia / 60)).padStart(2, "0")}:${String(enElDia % 60).padStart(2, "0")}`;
}

const esquemaHora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Escribe una hora válida.");
/** Una hora de fin puede ser "24:00": hasta el final del día. */
const esquemaHoraFin = z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d|24:00)$/, "Escribe una hora válida.");
const esquemaDia = z.number().int().min(1).max(7) as z.ZodType<DiaSemana>;

export const esquemaDiaHorario = z
  .object({ dia: esquemaDia, abre: z.boolean(), apertura: esquemaHora, cierre: esquemaHora })
  .refine((dia) => !dia.abre || dia.apertura !== dia.cierre, { message: "La apertura y el cierre no pueden ser iguales.", path: ["cierre"] });

export const esquemaHorario = z.object({
  duracionTurno: z.union([z.literal(60), z.literal(90)], "Elige 60 o 90 minutos."),
  dias: z
    .array(esquemaDiaHorario)
    .length(7, "Indica el horario de los 7 días.")
    .refine((dias) => new Set(dias.map((dia) => dia.dia)).size === 7, "Cada día debe aparecer una sola vez."),
});

/** Precio en céntimos, de S/ 1 a S/ 2 000. */
const esquemaPrecio = z.number("Escribe el precio.").int().min(100, "El precio mínimo es S/ 1.00.").max(200_000, "El precio máximo es S/ 2 000.00.");

export const esquemaTarifa = z
  .object({
    dias: z
      .array(esquemaDia)
      .min(1, "Elige al menos un día.")
      .refine((dias) => new Set(dias).size === dias.length, "Hay días repetidos."),
    desde: esquemaHora,
    hasta: esquemaHoraFin,
    precio: esquemaPrecio,
  })
  .refine((tarifa) => aMinutos(tarifa.desde) < aMinutos(tarifa.hasta), { message: "La hora de fin debe ser después del inicio.", path: ["hasta"] });

export const esquemaTarifasCancha = z.object({
  tarifas: z.array(esquemaTarifa).max(40, "Usa como máximo 40 franjas."),
  precioFeriado: esquemaPrecio.nullable(),
});

export const esquemaCopiarTarifas = z.object({ destinos: z.array(z.uuid()).min(1, "Elige al menos una cancha.") });

export const ESTADOS_TURNO = {
  disponible: "Libre",
  en_proceso: "En proceso",
  reservado: "Reservado",
  evento: "Evento",
  sin_precio: "Sin precio",
  bloqueado: "Bloqueado",
  mantenimiento: "En mantenimiento",
} as const;

export const esquemaTurno = z.object({
  canchaId: z.uuid(),
  /** Inicio y fin en hora de Lima, con su desfase: "2026-12-07T19:00:00-05:00". */
  inicio: z.string(),
  fin: z.string(),
  precio: z.number().int().nullable(),
  estado: z.enum(Object.keys(ESTADOS_TURNO) as [keyof typeof ESTADOS_TURNO]),
  motivo: z.string().nullable(),
});

/** Los turnos de un día. Un día cerrado no tiene turnos. */
export const esquemaDiaTurnos = z.object({
  fecha: z.iso.date(),
  cerrado: z.boolean(),
  motivo: z.string().nullable(),
  feriado: z.string().nullable(),
  turnos: z.array(esquemaTurno),
});

export type DiaHorario = z.infer<typeof esquemaDiaHorario>;
export type Horario = z.infer<typeof esquemaHorario>;
export type Tarifa = z.infer<typeof esquemaTarifa>;
export type TarifasCancha = z.infer<typeof esquemaTarifasCancha>;
export type Turno = z.infer<typeof esquemaTurno>;
export type DiaTurnos = z.infer<typeof esquemaDiaTurnos>;
export type EstadoTurno = keyof typeof ESTADOS_TURNO;
