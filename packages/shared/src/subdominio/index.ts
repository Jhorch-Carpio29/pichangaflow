import { z } from "zod";

export const SUBDOMINIOS_RESERVADOS = ["www", "admin", "api", "app"] as const;

export const SUBDOMINIO_ADMIN = "admin";

const DOMINIOS_BASE = ["localhost", "pichangaflow.online"] as const;

export const esquemaSubdominio = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/, "Usa de 3 a 30 letras minúsculas, números o guiones, sin guion al inicio ni al final.")
  .refine((valor) => !(SUBDOMINIOS_RESERVADOS as readonly string[]).includes(valor), "Ese subdominio está reservado. Elige otro.");

/** Devuelve el subdominio de un host, o `null` si es el dominio principal o un host desconocido. */
export function extraerSubdominio(host: string): string | null {
  const nombre = host.split(":")[0]?.toLowerCase() ?? "";

  for (const base of DOMINIOS_BASE) {
    if (!nombre.endsWith(`.${base}`)) continue;

    const subdominio = nombre.slice(0, -base.length - 1);
    return subdominio.includes(".") ? null : subdominio;
  }

  return null;
}
