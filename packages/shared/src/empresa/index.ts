import { z } from "zod";
import { esquemaSubdominio } from "../subdominio";

const CONTRASTE_MINIMO = 4.5;

function luminosidadCanal(valor: number) {
  const canal = valor / 255;
  return canal <= 0.03928 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4;
}

/** Contraste de un color `#rrggbb` contra el blanco, según WCAG. */
export function contrasteConBlanco(color: string): number {
  const [rojo, verde, azul] = [1, 3, 5].map((inicio) => luminosidadCanal(Number.parseInt(color.slice(inicio, inicio + 2), 16)));
  const luminosidad = 0.2126 * (rojo ?? 0) + 0.7152 * (verde ?? 0) + 0.0722 * (azul ?? 0);
  return 1.05 / (luminosidad + 0.05);
}

function aHex(canal: number) {
  return Math.round(Math.max(0, Math.min(255, canal))).toString(16).padStart(2, "0");
}

/**
 * Oscurece un color `#rrggbb` lo justo para que el texto blanco se lea (contraste 4.5:1).
 * Si ya se lee, lo devuelve igual.
 */
export function ajustarContraste(color: string): { color: string; ajustado: boolean } {
  const normal = color.toLowerCase();
  if (contrasteConBlanco(normal) >= CONTRASTE_MINIMO) return { color: normal, ajustado: false };

  const canales = [1, 3, 5].map((inicio) => Number.parseInt(normal.slice(inicio, inicio + 2), 16));

  for (let factor = 0.97; factor > 0; factor -= 0.03) {
    const candidato = `#${canales.map((canal) => aHex(canal * factor)).join("")}`;
    if (contrasteConBlanco(candidato) >= CONTRASTE_MINIMO) return { color: candidato, ajustado: true };
  }

  return { color: "#000000", ajustado: true };
}

export const esquemaColorLibre = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Elige un color válido.");

export const esquemaNombre = z.string().trim().min(3, "Escribe al menos 3 caracteres.").max(80, "Usa como máximo 80 caracteres.");

const esquemaRuc = z.string().regex(/^\d{11}$/, "El RUC debe tener 11 dígitos.");

const esquemaColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Elige un color válido.")
  .refine((color) => contrasteConBlanco(color) >= CONTRASTE_MINIMO, "Ese color es muy claro. Elige uno más oscuro para que el texto se lea bien.");

export const esquemaCrearEmpresa = z.object({
  nombre: esquemaNombre,
  ruc: esquemaRuc,
  subdominio: esquemaSubdominio,
  planId: z.uuid("Elige un plan."),
  colorMarca: esquemaColor.nullable().optional(),
});

export const esquemaEditarEmpresa = z.object({
  nombre: esquemaNombre.optional(),
  ruc: esquemaRuc.optional(),
  planId: z.uuid("Elige un plan.").optional(),
  colorMarca: esquemaColor.nullable().optional(),
});

export const esquemaEstadoEmpresa = z.enum(["preparando", "activa", "suspendida", "con_error"]);

export const esquemaEmpresa = z.object({
  id: z.uuid(),
  nombre: z.string(),
  ruc: z.string(),
  subdominio: z.string(),
  estado: esquemaEstadoEmpresa,
  planId: z.uuid(),
  plan: z.string(),
  colorMarca: z.string().nullable(),
  creadoEn: z.iso.datetime(),
});

const limitePlan = (que: string) => z.number().int(`Escribe un número entero de ${que}.`).min(1, `Mínimo 1 ${que.replace(/s$/, "")}.`).max(100, `Máximo 100 ${que}.`);

/** Lo que el Admin Global define de un plan (RF-AG-08). El precio va en céntimos. */
export const esquemaDatosPlan = z.object({
  nombre: z.string().trim().min(3, "Escribe al menos 3 caracteres.").max(40, "Usa como máximo 40 caracteres."),
  precioMensual: z.number().int().min(0, "El precio no puede ser negativo.").max(10_000_000),
  maxCanchas: limitePlan("canchas"),
  maxPersonal: limitePlan("personas"),
});

export const esquemaPlan = esquemaDatosPlan.extend({ id: z.uuid(), nombre: z.string() });

export const esquemaEmpresaPublica = z.object({
  /** Para marcarla como favorita. */
  id: z.uuid(),
  nombre: z.string(),
  subdominio: z.string(),
  colorMarca: z.string().nullable(),
  /** Dirección del logo en `/api/archivos/…`, o `null` para usar las iniciales. */
  logoUrl: z.string().nullable().default(null),
});

export type CrearEmpresa = z.infer<typeof esquemaCrearEmpresa>;
export type EditarEmpresa = z.infer<typeof esquemaEditarEmpresa>;
export type EstadoEmpresa = z.infer<typeof esquemaEstadoEmpresa>;
export type EmpresaResumen = z.infer<typeof esquemaEmpresa>;
export type PlanResumen = z.infer<typeof esquemaPlan>;
export type DatosPlan = z.infer<typeof esquemaDatosPlan>;
export type EmpresaPublica = z.infer<typeof esquemaEmpresaPublica>;
