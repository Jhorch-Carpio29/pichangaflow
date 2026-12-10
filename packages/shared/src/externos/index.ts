import { z } from "zod";

/** Pesos de SUNAT para el dígito verificador del RUC. */
const PESOS_RUC = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2] as const;

/** RUC de 11 dígitos, con prefijo 10, 15, 17 o 20 y dígito verificador correcto (módulo 11). */
export function esRucValido(ruc: string): boolean {
  if (!/^(10|15|17|20)[0-9]{9}$/.test(ruc)) return false;
  const suma = PESOS_RUC.reduce((total, peso, indice) => total + peso * Number(ruc[indice]), 0);
  const digito = (11 - (suma % 11)) % 10;
  return digito === Number(ruc[10]);
}

export const esquemaNumeroDni = z.string().regex(/^[0-9]{8}$/, "El DNI tiene 8 dígitos.");
export const esquemaNumeroRuc = z.string().refine(esRucValido, "El RUC no es válido: revisa sus 11 dígitos.");

/** Las APIs de DNI y RUC, en el orden en que se prueban. */
export const FUENTES_DOCUMENTOS = ["Decolecta", "apiperu.dev", "Factiliza"] as const;
const esquemaFuente = z.enum(FUENTES_DOCUMENTOS);

/**
 * Persona consultada por DNI (RF-EXT-01). Decolecta y apiperu.dev dan solo nombres y apellidos;
 * Factiliza además dirección, ubigeo, fecha de nacimiento y sexo (los que falten llegan en `null`).
 */
export const esquemaPersonaConsultada = z.object({
  numero: z.string(),
  nombres: z.string(),
  apellidoPaterno: z.string(),
  apellidoMaterno: z.string(),
  nombreCompleto: z.string(),
  direccion: z.string().nullable(),
  distrito: z.string().nullable(),
  provincia: z.string().nullable(),
  departamento: z.string().nullable(),
  fechaNacimiento: z.iso.date().nullable(),
  sexo: z.enum(["M", "F"]).nullable(),
  fuente: esquemaFuente,
});

/** Contribuyente consultado por RUC (RF-EXT-02). */
export const esquemaContribuyente = z.object({
  numero: z.string(),
  razonSocial: z.string(),
  direccion: z.string().nullable(),
  estado: z.string().nullable(),
  condicion: z.string().nullable(),
  fuente: esquemaFuente,
});

/** Pronóstico de una hora del día (RF-EXT-04). */
export const esquemaHoraClima = z.object({
  hora: z.string(),
  temperatura: z.number(),
  lluvia: z.number().nullable(),
  codigo: z.number().int(),
});

export const esquemaClimaDelDia = z.object({ fecha: z.string(), horas: z.array(esquemaHoraClima) });

export type FuenteDocumentos = z.infer<typeof esquemaFuente>;
export type PersonaConsultada = z.infer<typeof esquemaPersonaConsultada>;
export type Contribuyente = z.infer<typeof esquemaContribuyente>;
export type HoraClima = z.infer<typeof esquemaHoraClima>;
export type ClimaDelDia = z.infer<typeof esquemaClimaDelDia>;

/** Días de pronóstico que da Open-Meteo, contando hoy. */
export const DIAS_PRONOSTICO = 16;

export type TipoClima = "despejado" | "nublado" | "neblina" | "llovizna" | "lluvia" | "tormenta" | "nieve";

/** Traduce el código WMO del clima a un tipo y un texto corto. */
export function describirClima(codigo: number): { tipo: TipoClima; texto: string } {
  if (codigo === 0) return { tipo: "despejado", texto: "Despejado" };
  if (codigo <= 2) return { tipo: "nublado", texto: "Parcialmente nublado" };
  if (codigo === 3) return { tipo: "nublado", texto: "Nublado" };
  if (codigo === 45 || codigo === 48) return { tipo: "neblina", texto: "Neblina" };
  if (codigo >= 51 && codigo <= 57) return { tipo: "llovizna", texto: "Llovizna" };
  if ((codigo >= 61 && codigo <= 67) || (codigo >= 80 && codigo <= 82)) return { tipo: "lluvia", texto: "Lluvia" };
  if ((codigo >= 71 && codigo <= 77) || codigo === 85 || codigo === 86) return { tipo: "nieve", texto: "Nieve o granizo" };
  if (codigo >= 95) return { tipo: "tormenta", texto: "Tormenta" };
  return { tipo: "nublado", texto: "Variable" };
}
