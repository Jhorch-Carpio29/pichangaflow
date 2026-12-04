import { z } from "zod";

/** Valores con los que empieza cada complejo (RF-CFG-09). */
export const POLITICAS_POR_DEFECTO = {
  separacionMin: 5,
  avisoPagoMin: 30,
  anticipacionMinHoras: 0,
  anticipacionMaxDias: 30,
  cancelacionHoras: 24,
  adelantoEventoPct: 50,
  plazoAdelantoDias: 3,
} as const;

const entero = (minimo: number, maximo: number, unidad: string) =>
  z.coerce
    .number("Escribe un número.")
    .int("Escribe un número entero.")
    .min(minimo, `El mínimo es ${minimo} ${unidad}.`)
    .max(maximo, `El máximo es ${maximo} ${unidad}.`);

export const esquemaPoliticas = z
  .object({
    /** Minutos que un turno queda separado mientras el cliente paga. */
    separacionMin: entero(2, 30, "minutos"),
    /** Minutos sin verificar un pago antes de avisar al cajero. */
    avisoPagoMin: entero(5, 240, "minutos"),
    anticipacionMinHoras: entero(0, 72, "horas"),
    anticipacionMaxDias: entero(1, 180, "días"),
    /** Horas antes del turno hasta las que se devuelve el dinero al cancelar. */
    cancelacionHoras: entero(0, 168, "horas"),
    adelantoEventoPct: entero(0, 100, "%"),
    plazoAdelantoDias: entero(1, 30, "días"),
  })
  .refine((politicas) => politicas.anticipacionMinHoras < politicas.anticipacionMaxDias * 24, {
    message: "La anticipación mínima debe ser menor que la máxima.",
    path: ["anticipacionMinHoras"],
  });

export const MEDIOS_DE_PAGO = { yape: "Yape", plin: "Plin", culqi: "Tarjeta (Culqi)" } as const;

export type TipoMedioPago = keyof typeof MEDIOS_DE_PAGO;

export const esquemaTipoMedioPago = z.enum(Object.keys(MEDIOS_DE_PAGO) as [TipoMedioPago, ...TipoMedioPago[]]);

/** Lo que el admin edita de Yape o Plin. El QR se sube aparte, como imagen. */
export const esquemaDatosMedioPago = z.object({
  numero: z
    .string()
    .trim()
    .regex(/^(9\d{8})?$/, "El número debe ser un celular de 9 dígitos que empiece con 9.")
    .transform((numero) => numero || null)
    .nullable(),
  titular: z
    .string()
    .trim()
    .max(80, "Usa como máximo 80 caracteres.")
    .refine((titular) => titular === "" || titular.length >= 3, "Escribe el nombre del titular.")
    .transform((titular) => titular || null)
    .nullable(),
  activo: z.boolean(),
});

export const esquemaMedioPago = z.object({
  tipo: esquemaTipoMedioPago,
  numero: z.string().nullable(),
  titular: z.string().nullable(),
  qrUrl: z.string().nullable(),
  activo: z.boolean(),
});

export type Politicas = z.infer<typeof esquemaPoliticas>;
export type DatosMedioPago = z.infer<typeof esquemaDatosMedioPago>;
export type MedioPago = z.infer<typeof esquemaMedioPago>;
