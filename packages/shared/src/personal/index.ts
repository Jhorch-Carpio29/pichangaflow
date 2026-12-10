import { z } from "zod";
import { esquemaNombrePersona, esquemaRolPersonal } from "../acceso";

const esquemaCorreo = z
  .email("Escribe un correo válido.")
  .max(120)
  .transform((correo) => correo.toLowerCase());

/** Texto opcional: vacío pasa a `undefined`. */
const opcional = (maximo: number, mensaje: string) =>
  z
    .string()
    .trim()
    .max(maximo, mensaje)
    .transform((texto) => texto || undefined)
    .optional();

/**
 * Ficha del trabajador (opcional): la llena sola Factiliza al escribir el DNI o el admin a mano.
 * Se guarda por complejo, en su membresía; los clientes no la tienen.
 */
export const esquemaFichaPersonal = z.object({
  celular: z
    .string()
    .trim()
    .regex(/^(9\d{8})?$/, "El celular tiene 9 dígitos y empieza en 9.")
    .transform((celular) => celular || undefined)
    .optional(),
  fechaNacimiento: z
    .string()
    .trim()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/, "Elige una fecha válida.")
    .transform((fecha) => fecha || undefined)
    .optional(),
  sexo: z
    .enum(["M", "F", ""])
    .transform((sexo) => sexo || undefined)
    .optional(),
  direccion: opcional(160, "La dirección es muy larga."),
  distrito: opcional(60, "El distrito es muy largo."),
  provincia: opcional(60, "La provincia es muy larga."),
  departamento: opcional(60, "El departamento es muy largo."),
});

export const esquemaInvitarPersonal = esquemaFichaPersonal.extend({
  nombre: esquemaNombrePersona,
  correo: esquemaCorreo,
  dni: z
    .string()
    .trim()
    .regex(/^(\d{8})?$/, "El DNI debe tener 8 dígitos.")
    .transform((dni) => dni || undefined)
    .optional(),
  rol: z.enum(["cajero", "garitero"], "Elige el rol."),
});

export const esquemaInvitarAdmin = z.object({ nombre: esquemaNombrePersona, correo: esquemaCorreo });

export const esquemaPersona = z.object({
  id: z.uuid(),
  nombre: z.string(),
  correo: z.string(),
  dni: z.string().nullable(),
  rol: esquemaRolPersonal,
  activa: z.boolean(),
  /** Falso mientras la persona no acepte su invitación. */
  cuentaActivada: z.boolean(),
  /** Datos del trabajador en este complejo; `null` si no se registraron. */
  ficha: z
    .object({
      celular: z.string().optional(),
      fechaNacimiento: z.string().optional(),
      sexo: z.enum(["M", "F"]).optional(),
      direccion: z.string().optional(),
      distrito: z.string().optional(),
      provincia: z.string().optional(),
      departamento: z.string().optional(),
    })
    .nullable(),
});

export type FichaPersonal = NonNullable<z.infer<typeof esquemaPersona>["ficha"]>;
export type InvitarPersonal = z.infer<typeof esquemaInvitarPersonal>;
export type InvitarAdmin = z.infer<typeof esquemaInvitarAdmin>;
export type Persona = z.infer<typeof esquemaPersona>;
