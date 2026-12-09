import { z } from "zod";
import { esquemaCobro, esquemaMedioCaja, esquemaMonto } from "../caja";

export const TIPOS_VEHICULO = { auto: "Auto", moto: "Moto", otro: "Otro" } as const;
export type TipoVehiculo = keyof typeof TIPOS_VEHICULO;

export const esquemaConfiguracionCochera = z.object({
  espacios: z.number("Escribe los espacios.").int("Escribe un número entero.").min(0, "No puede ser negativo.").max(2_000, "Son demasiados espacios."),
  tarifaHora: esquemaMonto("Escribe la tarifa por hora."),
  horasGratis: z.number("Escribe las horas gratis.").int("Escribe un número entero.").min(0, "No puede ser negativo.").max(24, "Como máximo 24 horas."),
  activa: z.boolean(),
});

/** Placa en mayúsculas, sin espacios ni guiones: "abc-123" → "ABC123". */
export const normalizarPlaca = (placa: string) => placa.toUpperCase().replace(/[^A-Z0-9]/g, "");
export const FORMA_PLACA = /^[A-Z0-9]{5,8}$/;

export const esquemaPlaca = z.string().trim().transform(normalizarPlaca).pipe(z.string().regex(FORMA_PLACA, "Revisa la placa."));

export type ConfiguracionCochera = z.infer<typeof esquemaConfiguracionCochera>;

export const esquemaTipoVehiculo = z.enum(Object.keys(TIPOS_VEHICULO) as [TipoVehiculo, ...TipoVehiculo[]], "Elige el tipo de vehículo.");

/** El ingreso de un vehículo; `id` lo genera el navegador: repetirlo no ocupa otro espacio. */
export const esquemaNuevoIngreso = z.object({
  id: z.uuid(),
  placa: esquemaPlaca,
  tipo: esquemaTipoVehiculo,
  /** La reserva de hoy del cliente, si tiene: da las horas gratis. */
  reservaId: z.uuid().nullable().optional(),
});

export const esquemaEstadia = z.object({
  id: z.uuid(),
  placa: z.string(),
  tipo: esquemaTipoVehiculo,
  reservaId: z.uuid().nullable(),
  /** Quién reservó y a qué hora, para el garitero. */
  reserva: z.string().nullable(),
  ingreso: z.string(),
  salida: z.string().nullable(),
  minutos: z.number().int().nullable(),
  monto: z.number().int().nullable(),
  medio: esquemaMedioCaja.nullable(),
});

/** La cochera al día: configuración, libres y vehículos adentro (en vivo). */
export const esquemaCochera = z.object({
  configuracion: esquemaConfiguracionCochera,
  ocupados: z.number().int(),
  libres: z.number().int(),
  adentro: z.array(esquemaEstadia),
});

/** Lo que se cobra si sale ahora. */
export const esquemaCuentaCochera = z.object({
  minutos: z.number().int(),
  horas: z.number().int(),
  horasGratis: z.number().int(),
  monto: z.number().int(),
});

export const esquemaSalidaCochera = z.object({ ...esquemaCobro, medio: esquemaMedioCaja.optional() });
export const esquemaSalidaRegistrada = z.object({ estadia: esquemaEstadia, vuelto: z.number().int().nullable() });

export type NuevoIngreso = z.infer<typeof esquemaNuevoIngreso>;
export type Estadia = z.infer<typeof esquemaEstadia>;
export type Cochera = z.infer<typeof esquemaCochera>;
export type CuentaCochera = z.infer<typeof esquemaCuentaCochera>;
export type SalidaCochera = z.infer<typeof esquemaSalidaCochera>;
export type SalidaRegistrada = z.infer<typeof esquemaSalidaRegistrada>;
