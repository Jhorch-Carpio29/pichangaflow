import { z } from "zod";

/** Medios con los que se cobra en caja. */
export const MEDIOS_CAJA = { efectivo: "Efectivo", yape: "Yape", plin: "Plin" } as const;
export type MedioCaja = keyof typeof MEDIOS_CAJA;
export const esquemaMedioCaja = z.enum(["efectivo", "yape", "plin"], "Elige el medio de pago.");

/** Montos en céntimos: hasta S/ 100 000.00 por operación. */
const MAXIMO = 10_000_000;
const esquemaMonto = (mensaje: string) => z.number(mensaje).int(mensaje).min(0, mensaje).max(MAXIMO, "El monto es muy alto.");
const esquemaMontoPositivo = (mensaje: string) => esquemaMonto(mensaje).min(1, mensaje);

const esquemaMotivo = z.string().trim().min(3, "Escribe el motivo.").max(120, "El motivo es muy largo.");
const esquemaOperacion = z
  .string()
  .trim()
  .regex(/^[0-9A-Za-z-]{0,30}$/, "El número de operación solo lleva letras y números.")
  .transform((operacion) => operacion || null)
  .nullable()
  .optional();

// ── Turno de caja ─────────────────────────────────────────────

export const esquemaAperturaTurno = z.object({ inicial: esquemaMonto("Escribe el efectivo con el que empiezas.") });

export const TIPOS_MOVIMIENTO = {
  reserva: "Reserva",
  diferencia: "Diferencia de reprogramación",
  venta: "Venta",
  evento: "Pago de evento",
  cochera: "Cochera",
  ingreso: "Ingreso",
  egreso: "Egreso",
  devolucion: "Devolución",
  anulacion: "Venta anulada",
} as const;
export type TipoMovimiento = keyof typeof TIPOS_MOVIMIENTO;

/** Lo que el cajero anota a mano: solo efectivo y con motivo (RF-CAJ-08). */
export const esquemaNuevoMovimiento = z.object({
  tipo: z.enum(["ingreso", "egreso"], "Elige si entra o sale dinero."),
  monto: esquemaMontoPositivo("Escribe un monto mayor a cero."),
  motivo: esquemaMotivo,
});

export const esquemaMovimientoCaja = z.object({
  id: z.uuid(),
  tipo: z.enum(Object.keys(TIPOS_MOVIMIENTO) as [TipoMovimiento, ...TipoMovimiento[]]),
  medio: esquemaMedioCaja,
  /** Con signo: positivo entra a la caja, negativo sale. */
  monto: z.number().int(),
  motivo: z.string().nullable(),
  numeroOperacion: z.string().nullable(),
  creadoEn: z.string(),
});

/** Montos por medio de pago. */
export const esquemaPorMedio = z.object({ efectivo: z.number().int(), yape: z.number().int(), plin: z.number().int() });

export const esquemaTurnoCaja = z.object({
  id: z.uuid(),
  usuarioNombre: z.string(),
  inicial: z.number().int(),
  estado: z.enum(["abierto", "cerrado"]),
  abiertoEn: z.string(),
  cerradoEn: z.string().nullable(),
  /** Lo que debería haber: inicial + movimientos (abierto) o lo calculado al cerrar. */
  esperado: esquemaPorMedio,
  contado: esquemaPorMedio.nullable(),
  diferencia: esquemaPorMedio.nullable(),
  movimientos: z.number().int(),
  /** Abierto más de lo normal: el admin lo ve resaltado. */
  largo: z.boolean(),
});

export const esquemaTurnoActual = esquemaTurnoCaja.nullable();
export const esquemaTurnosCaja = z.array(esquemaTurnoCaja);
export const esquemaMovimientosCaja = z.array(esquemaMovimientoCaja);
export const esquemaDetalleTurno = z.object({ turno: esquemaTurnoCaja, movimientos: z.array(esquemaMovimientoCaja) });

export const esquemaCierreTurno = z.object({
  contado: z.object({
    efectivo: esquemaMonto("Escribe el efectivo contado."),
    yape: esquemaMonto("Escribe lo recibido por Yape."),
    plin: esquemaMonto("Escribe lo recibido por Plin."),
  }),
});

export type AperturaTurno = z.infer<typeof esquemaAperturaTurno>;
export type NuevoMovimiento = z.infer<typeof esquemaNuevoMovimiento>;
export type MovimientoCaja = z.infer<typeof esquemaMovimientoCaja>;
export type PorMedio = z.infer<typeof esquemaPorMedio>;
export type TurnoCaja = z.infer<typeof esquemaTurnoCaja>;
export type DetalleTurno = z.infer<typeof esquemaDetalleTurno>;
export type CierreTurno = z.infer<typeof esquemaCierreTurno>;

// ── Clientes y reserva en mostrador ───────────────────────────

export const esquemaDni = z.string().trim().regex(/^[0-9]{8}$/, "El DNI tiene 8 dígitos.");
export const esquemaRuc = z.string().trim().regex(/^(10|15|17|20)[0-9]{9}$/, "El RUC tiene 11 dígitos y empieza en 10, 15, 17 o 20.");

export const esquemaNuevoClienteMostrador = z.object({
  dni: esquemaDni,
  nombre: z.string().trim().min(2, "Escribe el nombre.").max(120, "El nombre es muy largo."),
  celular: z.string().trim().regex(/^9[0-9]{8}$/, "El celular tiene 9 dígitos y empieza en 9."),
  correo: z
    .email("Revisa el correo.")
    .trim()
    .toLowerCase()
    .nullable()
    .optional()
    .or(z.literal("").transform(() => null)),
});

export const esquemaClienteMostrador = z.object({ id: z.uuid(), dni: z.string(), nombre: z.string(), celular: z.string(), correo: z.string().nullable() });

/** El cobro: en efectivo pide lo recibido para el vuelto; en Yape o Plin, la operación es opcional. */
const esquemaCobro = {
  medio: esquemaMedioCaja,
  recibido: esquemaMonto("Escribe cuánto recibiste.").nullable().optional(),
  operacion: esquemaOperacion,
};

export const esquemaReservaMostrador = z.object({
  /** Lo genera el navegador: repetir el cobro con el mismo id no cobra dos veces. */
  id: z.uuid(),
  canchaId: z.uuid("Elige una cancha."),
  inicio: z.iso.datetime({ offset: true, message: "Elige un turno." }),
  turnos: z.number().int().min(1).max(4, "Hasta 4 turnos seguidos."),
  clienteId: z.uuid("Elige al cliente."),
  ...esquemaCobro,
});

export type NuevoClienteMostrador = z.infer<typeof esquemaNuevoClienteMostrador>;
export type ClienteMostrador = z.infer<typeof esquemaClienteMostrador>;
export type ReservaMostrador = z.infer<typeof esquemaReservaMostrador>;

// ── Comprobante interno ───────────────────────────────────────

export const LEYENDA_COMPROBANTE = "Comprobante interno, no válido para SUNAT";

export const esquemaDocumentoComprobante = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("dni"), numero: esquemaDni, nombre: z.string().trim().min(2, "Escribe el nombre.").max(120) }),
  z.object({ tipo: z.literal("ruc"), numero: esquemaRuc, nombre: z.string().trim().min(2, "Escribe la razón social.").max(160) }),
]);

export const esquemaNuevoComprobante = z
  .object({ ventaId: z.uuid().optional(), reservaId: z.uuid().optional(), pagoEventoId: z.uuid().optional(), documento: esquemaDocumentoComprobante.nullable().optional() })
  .refine((datos) => [datos.ventaId, datos.reservaId, datos.pagoEventoId].filter(Boolean).length === 1, "Indica la venta, la reserva o el pago del evento.");

export const esquemaComprobante = z.object({
  numero: z.number().int(),
  documento: z.object({ tipo: z.enum(["dni", "ruc"]), numero: z.string() }).nullable(),
  clienteNombre: z.string().nullable(),
  detalle: z.array(z.object({ descripcion: z.string(), cantidad: z.number().int(), precio: z.number().int() })),
  total: z.number().int(),
  medio: esquemaMedioCaja,
  emitidoPor: z.string(),
  emitidoEn: z.string(),
  complejo: z.object({ nombre: z.string(), direccion: z.string().nullable(), telefono: z.string().nullable() }),
  clienteCelular: z.string().nullable(),
});

export const esquemaEnvioComprobante = z.object({ correo: z.email("Revisa el correo.").trim().toLowerCase() });

export type DocumentoComprobante = z.infer<typeof esquemaDocumentoComprobante>;
export type NuevoComprobante = z.infer<typeof esquemaNuevoComprobante>;
export type Comprobante = z.infer<typeof esquemaComprobante>;

export { esquemaCobro, esquemaMonto, esquemaMontoPositivo, esquemaMotivo, esquemaOperacion };
