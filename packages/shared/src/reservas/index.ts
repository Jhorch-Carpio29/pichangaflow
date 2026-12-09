import { z } from "zod";
import { esquemaMedioCaja, esquemaOperacion } from "../caja";
import { esquemaDiaTurnos } from "../complejo/horario";

export const ESTADOS_RESERVA = {
  separada: "Separada",
  por_verificar: "Por verificar",
  pagada: "Pagada",
  vencida: "Vencida",
  cancelada: "Cancelada",
  no_se_presento: "No se presentó",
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
  tipo: z.enum(["disponibilidad", "pagos", "reserva", "stock", "caja", "eventos", "aforo", "cochera", "avisos"]),
  fecha: z.iso.date().optional(),
  /** Solo en `avisos`: un rol (`caja`, `admin`) o el id de la persona. Nunca el texto del aviso. */
  para: z.string().max(40).optional(),
  reservaId: z.uuid().optional(),
  eventoId: z.uuid().optional(),
});

/** Cómo se pagó (o se intenta pagar) una reserva. La captura nunca viaja aquí: se pide aparte. */
export const esquemaPagoDeReserva = z.object({
  medio: z.enum(["yape", "plin", "efectivo", "culqi"]),
  numeroOperacion: z.string().nullable(),
  estado: z.enum(["por_verificar", "confirmado", "rechazado"]),
  tieneCaptura: z.boolean(),
});

/** Medio con el que el cliente puede pagar: solo se muestra al dueño de una reserva separada. */
export const esquemaMedioParaPagar = z.object({
  tipo: z.enum(["yape", "plin"]),
  numero: z.string(),
  titular: z.string(),
  qrUrl: z.string(),
});

export const esquemaReserva = z.object({
  id: z.uuid(),
  canchaId: z.uuid(),
  canchaNombre: z.string(),
  inicio: z.string(),
  fin: z.string(),
  turnos: z.number().int(),
  monto: z.number().int(),
  estado: esquemaEstadoReserva,
  /** Hasta cuándo se puede subir la captura (solo si está separada). */
  venceEn: z.string().nullable(),
  motivo: z.string().nullable(),
  reprogramada: z.boolean(),
  diferenciaPorCobrar: z.number().int(),
  pago: esquemaPagoDeReserva.nullable(),
  mediosPago: z.array(esquemaMedioParaPagar),
  /** Solo lo ven el cajero y el admin. */
  cliente: z.object({ nombre: z.string(), correo: z.string().nullable(), celular: z.string().nullable() }).nullable(),
  /** En "Mis reservas" y en la agenda del personal: qué se puede hacer hoy según la política del complejo. */
  acciones: z
    .object({
      cancelar: z.boolean(),
      /** Lo que se le devolvería si cancela ahora; `null` si no corresponde devolución. */
      devolucion: z.number().int().nullable(),
      reprogramar: z.boolean(),
      /** Hasta cuándo aplica la devolución o se puede reprogramar. */
      plazoHasta: z.string(),
      /** Solo el personal: pasaron 15 minutos del inicio de una pagada y el cliente no llegó. */
      inasistencia: z.boolean().default(false),
    })
    .nullable()
    .default(null),
});

export const esquemaMisReservas = z.array(esquemaReserva);

export const esquemaReprogramacion = z.object({
  canchaId: z.uuid("Elige una cancha."),
  inicio: z.iso.datetime({ offset: true, message: "Elige un turno." }),
  /** Solo el personal: con qué cobra en su turno la diferencia si el nuevo horario cuesta más. */
  medio: esquemaMedioCaja.optional(),
  operacion: esquemaOperacion,
});

export const esquemaCancelacion = z.object({ reserva: esquemaReserva, devolucion: z.number().int().nullable() });

/** Un pago que espera al cajero, con cuánto lleva esperando (RF-CAJ-02, RF-PAG-04). */
export const esquemaPagoPorVerificar = z.object({
  reserva: esquemaReserva,
  subidoEn: z.string(),
  minutos: z.number().int(),
  /** Lleva más minutos que el aviso de la política: se resalta. */
  atrasado: z.boolean(),
});

export const esquemaPagosPorVerificar = z.object({ avisoMin: z.number().int(), pagos: z.array(esquemaPagoPorVerificar) });

export const esquemaRechazoPago = z.object({
  motivo: z.string().trim().min(5, "Explica el motivo en pocas palabras.").max(200, "El motivo es muy largo."),
});

/** Las reservas activas de un día, para la agenda del personal. */
export const esquemaAgenda = z.object({ fecha: z.iso.date(), reservas: z.array(esquemaReserva) });

// ── Devoluciones (RF-PAG-07) ──────────────────────────────────

export const ESTADOS_DEVOLUCION = { pendiente: "Pendiente", hecha: "Hecha" } as const;

export const esquemaDevolucion = z.object({
  id: z.uuid(),
  monto: z.number().int(),
  estado: z.enum(["pendiente", "hecha"]),
  motivo: z.string().nullable(),
  creadaEn: z.string(),
  medio: esquemaMedioCaja.nullable(),
  hechaPor: z.string().nullable(),
  hechaEn: z.string().nullable(),
  reserva: z.object({
    id: z.uuid(),
    canchaNombre: z.string(),
    inicio: z.string(),
    fin: z.string(),
    clienteNombre: z.string(),
    clienteCelular: z.string().nullable(),
  }),
});

export const esquemaDevoluciones = z.array(esquemaDevolucion);

/** Cómo se devolvió el dinero. En efectivo sale del turno de quien la marca. */
export const esquemaDevolucionHecha = z.object({ medio: esquemaMedioCaja, operacion: esquemaOperacion });

/** Datos de la captura que acompañan a la imagen. */
export const esquemaDatosCaptura = z.object({
  medio: z.enum(["yape", "plin"], "Elige con qué pagaste."),
  operacion: z
    .string()
    .trim()
    .regex(/^[0-9A-Za-z-]{0,30}$/, "El número de operación solo lleva letras y números.")
    .transform((operacion) => operacion || null)
    .nullable()
    .optional(),
});

export type NuevaReserva = z.infer<typeof esquemaNuevaReserva>;
export type Reserva = z.infer<typeof esquemaReserva>;
export type MedioParaPagar = z.infer<typeof esquemaMedioParaPagar>;
export type Disponibilidad = z.infer<typeof esquemaDisponibilidad>;
export type Devolucion = z.infer<typeof esquemaDevolucion>;
export type DevolucionHecha = z.infer<typeof esquemaDevolucionHecha>;
export type AvisoEnVivo = z.infer<typeof esquemaAvisoEnVivo>;
export type PagoPorVerificar = z.infer<typeof esquemaPagoPorVerificar>;
export type PagosPorVerificar = z.infer<typeof esquemaPagosPorVerificar>;
export type Agenda = z.infer<typeof esquemaAgenda>;
export type Reprogramacion = z.infer<typeof esquemaReprogramacion>;
export type Cancelacion = z.infer<typeof esquemaCancelacion>;
