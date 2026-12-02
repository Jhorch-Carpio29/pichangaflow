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

const esquemaNombre = z.string().trim().min(3, "Escribe al menos 3 caracteres.").max(80, "Usa como máximo 80 caracteres.");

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

export const esquemaPlan = z.object({ id: z.uuid(), nombre: z.string() });

export const esquemaEmpresaPublica = z.object({
  nombre: z.string(),
  subdominio: z.string(),
  colorMarca: z.string().nullable(),
});

export type CrearEmpresa = z.infer<typeof esquemaCrearEmpresa>;
export type EditarEmpresa = z.infer<typeof esquemaEditarEmpresa>;
export type EstadoEmpresa = z.infer<typeof esquemaEstadoEmpresa>;
export type EmpresaResumen = z.infer<typeof esquemaEmpresa>;
export type PlanResumen = z.infer<typeof esquemaPlan>;
export type EmpresaPublica = z.infer<typeof esquemaEmpresaPublica>;
