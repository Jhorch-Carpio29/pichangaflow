import { z } from "zod";
import { esquemaNombrePersona } from "../acceso";
import { esquemaDni } from "../caja";

const vacioANulo = (valor: unknown) => (typeof valor === "string" && valor.trim() === "" ? null : valor);

export const esquemaCelularCuenta = z.string().trim().regex(/^9\d{8}$/, "El celular tiene 9 dígitos y empieza en 9.");

export const esquemaPerfil = z.object({
  nombre: z.string(),
  correo: z.string(),
  dni: z.string().nullable(),
  celular: z.string().nullable(),
  /** Correo nuevo que espera confirmación. */
  correoPendiente: z.string().nullable(),
});

export const esquemaCambioPerfil = z.object({
  nombre: esquemaNombrePersona,
  dni: z.preprocess(vacioANulo, esquemaDni.nullable()).default(null),
  celular: z.preprocess(vacioANulo, esquemaCelularCuenta.nullable()).default(null),
});

export const esquemaCambioCorreo = z.object({
  correo: z
    .email("Escribe un correo válido.")
    .max(120)
    .transform((correo) => correo.toLowerCase()),
});

export const esquemaCambioClave = z.object({
  actual: z.string().min(1, "Escribe tu contraseña actual.").max(200),
  nueva: z.string().min(8, "La contraseña debe tener al menos 8 caracteres.").max(200),
});

export const esquemaComplejoCliente = z.object({
  id: z.uuid(),
  nombre: z.string(),
  subdominio: z.string(),
  logoUrl: z.string().nullable(),
  favorito: z.boolean(),
  disponible: z.boolean(),
});

export const esquemaFiltrosHistorial = z.object({
  empresaId: z.uuid().optional(),
  anio: z.coerce.number().int().min(2020).max(2100).optional(),
  /** Cursor: `inicio|id` de la última fila vista. */
  antesDe: z
    .string()
    .regex(/^[^|]+\|[0-9a-f-]{36}$/)
    .optional(),
});

export const esquemaFilaHistorial = z.object({
  id: z.uuid(),
  empresa: z.object({ id: z.uuid(), nombre: z.string(), subdominio: z.string(), disponible: z.boolean() }),
  cancha: z.string(),
  inicio: z.string(),
  fin: z.string(),
  monto: z.number().int(),
  estado: z.enum(["separada", "por_verificar", "pagada", "vencida", "cancelada", "no_se_presento"]),
  medio: z.enum(["yape", "plin", "efectivo", "culqi"]).nullable(),
});

export const esquemaHistorial = z.object({
  filas: z.array(esquemaFilaHistorial),
  siguiente: z.string().nullable(),
  /** Complejos que no respondieron: sus reservas no están en esta página. */
  faltan: z.array(z.string()),
});

export const esquemaEliminarCuenta = z.object({ clave: z.string().min(1, "Escribe tu contraseña.").max(200) });

export const esquemaPendienteCuenta = z.object({ complejo: z.string(), detalle: z.string(), inicio: z.string() });

export const HISTORIAL_POR_PAGINA = 20;
export const NOMBRE_ELIMINADO = "Cliente eliminado";

export type Perfil = z.infer<typeof esquemaPerfil>;
export type CambioPerfil = z.infer<typeof esquemaCambioPerfil>;
export type ComplejoCliente = z.infer<typeof esquemaComplejoCliente>;
export type FiltrosHistorial = z.infer<typeof esquemaFiltrosHistorial>;
export type FilaHistorial = z.infer<typeof esquemaFilaHistorial>;
export type Historial = z.infer<typeof esquemaHistorial>;
export type PendienteCuenta = z.infer<typeof esquemaPendienteCuenta>;
