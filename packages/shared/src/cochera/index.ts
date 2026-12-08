import { z } from "zod";
import { esquemaMonto } from "../caja";

export const TIPOS_VEHICULO = { auto: "Auto", moto: "Moto", otro: "Otro" } as const;
export type TipoVehiculo = keyof typeof TIPOS_VEHICULO;

export const esquemaConfiguracionCochera = z.object({
  espacios: z.number("Escribe los espacios.").int("Escribe un número entero.").min(0, "No puede ser negativo.").max(2_000, "Son demasiados espacios."),
  tarifaHora: esquemaMonto("Escribe la tarifa por hora."),
  horasGratis: z.number("Escribe las horas gratis.").int("Escribe un número entero.").min(0, "No puede ser negativo.").max(24, "Como máximo 24 horas."),
  activa: z.boolean(),
});

/** Placa en mayúsculas, sin espacios ni guiones: "abc-123" → "ABC123". */
export const esquemaPlaca = z
  .string()
  .trim()
  .transform((placa) => placa.toUpperCase().replace(/[^A-Z0-9]/g, ""))
  .pipe(z.string().regex(/^[A-Z0-9]{5,8}$/, "Revisa la placa."));

export type ConfiguracionCochera = z.infer<typeof esquemaConfiguracionCochera>;
