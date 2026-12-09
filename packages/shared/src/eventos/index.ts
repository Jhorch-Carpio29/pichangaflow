import { z } from "zod";
import { esquemaCobro, esquemaMontoPositivo, esquemaMotivo } from "../caja";

// ── Tipos y estados ───────────────────────────────────────────

export const TIPOS_EVENTO = {
  campeonato: "Campeonato",
  concierto: "Concierto",
  corporativo: "Evento corporativo",
  celebracion: "Celebración",
  otro: "Otro",
} as const;
export type TipoEvento = keyof typeof TIPOS_EVENTO;
const esquemaTipoEvento = z.enum(Object.keys(TIPOS_EVENTO) as [TipoEvento, ...TipoEvento[]], "Elige el tipo de evento.");

export const ESTADOS_EVENTO = {
  solicitado: "Solicitado",
  aprobado: "Aprobado",
  confirmado: "Confirmado",
  finalizado: "Finalizado",
  rechazado: "Rechazado",
  cancelado: "Cancelado",
} as const;
export type EstadoEvento = keyof typeof ESTADOS_EVENTO;
export const esquemaEstadoEvento = z.enum(Object.keys(ESTADOS_EVENTO) as [EstadoEvento, ...EstadoEvento[]]);

/** Un evento dura como máximo 30 días seguidos. */
export const MAXIMO_DIAS_EVENTO = 30;

// ── Tarifas por día ───────────────────────────────────────────

export const esquemaTarifaDia = z.object({ tarifaDia: esquemaMontoPositivo("Escribe una tarifa mayor a cero.").nullable() });

export const esquemaTarifasEventos = z.object({
  canchas: z.array(z.object({ id: z.uuid(), nombre: z.string(), tarifaDia: z.number().int().nullable() })),
  /** Tarifa por día del complejo completo; nula si no se alquila entero. */
  complejo: z.number().int().nullable(),
});

// ── Solicitud y registro ──────────────────────────────────────

const esquemaDia = z.iso.date("Elige la fecha.");
const esquemaCelular = z.string().trim().regex(/^9[0-9]{8}$/, "El celular tiene 9 dígitos y empieza en 9.");

const camposEvento = {
  tipo: esquemaTipoEvento,
  primerDia: esquemaDia,
  ultimoDia: esquemaDia,
  /** Las canchas elegidas o todo el complejo. */
  canchas: z.union([z.array(z.uuid()).min(1, "Elige al menos una cancha.").max(30), z.literal("complejo")], "Elige las canchas o el complejo completo."),
  asistentes: z.number("Escribe cuántas personas asistirán.").int("Escribe un número entero.").min(1, "Escribe cuántas personas asistirán.").max(100_000, "Son demasiadas personas."),
  aforo: z.number().int("Escribe un número entero.").min(1, "Escribe el aforo.").max(100_000, "El aforo es muy alto.").nullable().optional(),
  contacto: z.object({ nombre: z.string().trim().min(2, "Escribe el nombre de contacto.").max(120, "El nombre es muy largo."), celular: esquemaCelular }),
  comentario: z
    .string()
    .trim()
    .max(500, "Usa como máximo 500 caracteres.")
    .transform((texto) => texto || null)
    .nullable()
    .optional(),
};

type CamposEvento = { tipo: TipoEvento; primerDia: string; ultimoDia: string; aforo?: number | null };

/** Reglas comunes a la solicitud y al registro desde el panel. */
function reglasEvento<T extends z.ZodType<CamposEvento>>(esquema: T) {
  return esquema
    .refine((evento) => evento.ultimoDia >= evento.primerDia, { message: "El último día no puede ser antes del primero.", path: ["ultimoDia"] })
    .refine((evento) => diasDelEvento(evento.primerDia, evento.ultimoDia) <= MAXIMO_DIAS_EVENTO, {
      message: `Un evento dura como máximo ${MAXIMO_DIAS_EVENTO} días.`,
      path: ["ultimoDia"],
    })
    .refine((evento) => (evento.tipo === "concierto") === (evento.aforo != null), {
      message: "El aforo se indica solo en los conciertos.",
      path: ["aforo"],
    });
}

export const esquemaSolicitudEvento = reglasEvento(z.object(camposEvento));

/** El admin registra acuerdos hechos en persona o por teléfono: para un cliente con cuenta o de mostrador. */
export const esquemaNuevoEvento = reglasEvento(
  z.object({
    ...camposEvento,
    cliente: z.discriminatedUnion("tipo", [z.object({ tipo: z.literal("cuenta"), correo: z.email("Revisa el correo.").trim().toLowerCase() }), z.object({ tipo: z.literal("mostrador"), id: z.uuid() })], "Elige al cliente."),
    total: esquemaMontoPositivo("Escribe el total.").optional(),
    motivoAjuste: esquemaMotivo.optional(),
  }),
);

/** Días y espacios a revisar antes de pedir o registrar: devuelve lo que ya los ocupa. */
export const esquemaConsultaChoques = z.object({
  primerDia: esquemaDia,
  ultimoDia: esquemaDia,
  canchas: z.union([z.literal("complejo"), z.array(z.uuid()).min(1)]),
});
export type ConsultaChoques = z.infer<typeof esquemaConsultaChoques>;

export const esquemaAjusteTotal = z.object({ total: esquemaMontoPositivo("Escribe el total."), motivo: esquemaMotivo });
export const esquemaRechazoEvento = z.object({ motivo: esquemaMotivo });
export const esquemaCancelacionEvento = z.object({ motivo: esquemaMotivo, devolverTodo: z.boolean().default(false) });

/** Un cobro del adelanto o del saldo: el id lo genera el navegador (repetir no cobra dos veces). */
export const esquemaPagoEventoNuevo = z.object({ id: z.uuid(), monto: esquemaMontoPositivo("Escribe un monto mayor a cero."), ...esquemaCobro });

// ── Lo que devuelve la API ────────────────────────────────────

export const esquemaEvento = z.object({
  id: z.uuid(),
  tipo: esquemaTipoEvento,
  estado: esquemaEstadoEvento,
  cliente: z.object({ nombre: z.string(), correo: z.string().nullable() }),
  contacto: z.object({ nombre: z.string(), celular: z.string() }),
  primerDia: z.string(),
  ultimoDia: z.string(),
  dias: z.number().int(),
  complejoCompleto: z.boolean(),
  canchas: z.array(z.object({ id: z.uuid(), nombre: z.string(), tarifaDia: z.number().int().nullable() })),
  asistentes: z.number().int(),
  aforo: z.number().int().nullable(),
  comentario: z.string().nullable(),
  totalCalculado: z.number().int(),
  total: z.number().int(),
  motivoAjuste: z.string().nullable(),
  adelanto: z.number().int().nullable(),
  pagado: z.number().int(),
  saldo: z.number().int(),
  motivo: z.string().nullable(),
  venceEn: z.string().nullable(),
  creadoEn: z.string(),
});
export const esquemaEventos = z.array(esquemaEvento);

export const TIPOS_CHOQUE = { reserva: "Reserva", evento: "Evento", cierre: "Día cerrado", bloqueo: "Bloqueo" } as const;
export type TipoChoque = keyof typeof TIPOS_CHOQUE;

/** Lo que impide aprobar: hay que reprogramarlo, cancelarlo o quitarlo antes. */
export const esquemaChoque = z.object({
  tipo: z.enum(Object.keys(TIPOS_CHOQUE) as [TipoChoque, ...TipoChoque[]]),
  id: z.string(),
  canchaNombre: z.string().nullable(),
  inicio: z.string(),
  fin: z.string(),
  detalle: z.string(),
});

export const esquemaPagoEvento = z.object({
  id: z.uuid(),
  monto: z.number().int(),
  medio: z.enum(["efectivo", "yape", "plin"]),
  cobradoPor: z.string(),
  creadoEn: z.string(),
});

export const esquemaDetalleEvento = z.object({ evento: esquemaEvento, choques: z.array(esquemaChoque), pagos: z.array(esquemaPagoEvento) });

/** Lo que vuelve al cobrar: el pago, el evento al día y el vuelto si fue en efectivo. */
export const esquemaCobroEvento = z.object({ evento: esquemaEvento, pago: esquemaPagoEvento, vuelto: z.number().int().nullable() });

/** Lo que vuelve al cancelar: el evento y cuánto queda por devolver (0 si nada). */
export const esquemaEventoCancelado = z.object({ evento: esquemaEvento, devolucion: z.number().int() });

export type TarifaDia = z.infer<typeof esquemaTarifaDia>;
export type TarifasEventos = z.infer<typeof esquemaTarifasEventos>;
export type SolicitudEvento = z.infer<typeof esquemaSolicitudEvento>;
export type NuevoEvento = z.infer<typeof esquemaNuevoEvento>;
export type AjusteTotal = z.infer<typeof esquemaAjusteTotal>;
export type RechazoEvento = z.infer<typeof esquemaRechazoEvento>;
export type CancelacionEvento = z.infer<typeof esquemaCancelacionEvento>;
export type PagoEventoNuevo = z.infer<typeof esquemaPagoEventoNuevo>;
export type Evento = z.infer<typeof esquemaEvento>;
export type Choque = z.infer<typeof esquemaChoque>;
export type PagoEvento = z.infer<typeof esquemaPagoEvento>;
export type DetalleEvento = z.infer<typeof esquemaDetalleEvento>;
export type CobroEvento = z.infer<typeof esquemaCobroEvento>;
export type EventoCancelado = z.infer<typeof esquemaEventoCancelado>;

/** Días que dura un evento, contando el primero y el último. */
export function diasDelEvento(primerDia: string, ultimoDia: string): number {
  return Math.round((Date.parse(`${ultimoDia}T00:00:00Z`) - Date.parse(`${primerDia}T00:00:00Z`)) / 86_400_000) + 1;
}

// ── Entradas de concierto ─────────────────────────────────────

export const ESTADOS_ENTRADA = { valida: "Válida", usada: "Usada", anulada: "Anulada" } as const;
export type EstadoEntrada = keyof typeof ESTADOS_ENTRADA;

/** Tipos a generar: se suman a los ya generados con el mismo nombre. El id lo genera el navegador (repetir no duplica). */
export const esquemaNuevasEntradas = z.object({
  id: z.uuid(),
  tipos: z
    .array(
      z.object({
        nombre: z.string().trim().min(2, "Escribe el nombre del tipo.").max(40, "Usa como máximo 40 caracteres."),
        cantidad: z.number().int("Escribe un número entero.").min(1, "Escribe la cantidad.").max(100_000, "La cantidad es muy alta."),
      }),
    )
    .min(1, "Agrega al menos un tipo de entrada.")
    .max(10, "Usa como máximo 10 tipos.")
    .refine((tipos) => new Set(tipos.map(({ nombre }) => nombre.toLowerCase())).size === tipos.length, { message: "No repitas el nombre de un tipo." }),
});

export const esquemaAnulacionEntrada = z.object({ motivo: z.string().trim().min(3, "Escribe el motivo.").max(200, "Usa como máximo 200 caracteres.") });

export const esquemaEntrada = z.object({
  id: z.uuid(),
  codigo: z.string(),
  tipo: z.string(),
  estado: z.enum(Object.keys(ESTADOS_ENTRADA) as [EstadoEntrada, ...EstadoEntrada[]]),
  usadaEn: z.string().nullable(),
  motivoAnulacion: z.string().nullable(),
});
export const esquemaEntradas = z.array(esquemaEntrada);

/** Disponibles: válidas que aún no entraron. */
export const esquemaConteoEntradas = z.object({ generadas: z.number().int(), usadas: z.number().int(), anuladas: z.number().int(), disponibles: z.number().int() });

/** El aforo en vivo de un concierto: por tipo, el total y cuántas entradas aún se pueden generar. */
export const esquemaAforo = z.object({
  eventoId: z.uuid(),
  aforo: z.number().int(),
  porGenerar: z.number().int(),
  tipos: z.array(esquemaConteoEntradas.extend({ nombre: z.string() })),
  total: esquemaConteoEntradas,
});

export type NuevasEntradas = z.infer<typeof esquemaNuevasEntradas>;
export type AnulacionEntrada = z.infer<typeof esquemaAnulacionEntrada>;
export type Entrada = z.infer<typeof esquemaEntrada>;
export type ConteoEntradas = z.infer<typeof esquemaConteoEntradas>;
export type Aforo = z.infer<typeof esquemaAforo>;

// ── La puerta ─────────────────────────────────────────────────

/** Lo que ve el garitero en grande al validar una entrada (FR-019). */
export const RESULTADOS_INGRESO = {
  valida: "Válida",
  no_existe: "No existe",
  otro_evento: "Es de otro evento",
  otra_fecha: "Es de otra fecha",
  usada: "Ya se usó",
  anulada: "Anulada",
} as const;
export type ResultadoIngreso = keyof typeof RESULTADOS_INGRESO;

/** El código leído o digitado; `eventoId` es el concierto que se controla en la puerta. */
export const esquemaValidacionEntrada = z.object({
  codigo: z.string().trim().min(1, "Escribe el código de la entrada.").max(40, "El código es muy largo."),
  eventoId: z.uuid().optional(),
});

export const esquemaResultadoIngreso = z.object({
  resultado: z.enum(Object.keys(RESULTADOS_INGRESO) as [ResultadoIngreso, ...ResultadoIngreso[]]),
  tipo: z.string().nullable(),
  evento: z.string().nullable(),
  usadaEn: z.string().nullable(),
});

const esquemaConciertoEnPuerta = z.object({ id: z.uuid(), nombre: z.string(), primerDia: z.string(), ultimoDia: z.string() });

/** El concierto de hoy (o `null`) con su aforo: el escáner solo se muestra ese día (FR-021). Sin concierto hoy, el próximo. */
export const esquemaPuerta = z.object({
  concierto: esquemaConciertoEnPuerta.nullable(),
  aforo: esquemaAforo.nullable(),
  proximo: esquemaConciertoEnPuerta.nullable(),
});

export type ValidacionEntrada = z.infer<typeof esquemaValidacionEntrada>;
export type ResultadoDeIngreso = z.infer<typeof esquemaResultadoIngreso>;
export type Puerta = z.infer<typeof esquemaPuerta>;

/** Cómo se nombra un concierto en la puerta, en los archivos y en cada entrada impresa. */
export const nombreDelConcierto = (clienteNombre: string, primerDia: string) => `Concierto de ${clienteNombre} · ${primerDia}`;
