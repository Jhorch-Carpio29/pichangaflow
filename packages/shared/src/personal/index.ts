import { z } from "zod";
import { esquemaNombrePersona, esquemaRolPersonal } from "../acceso";

const esquemaCorreo = z
  .email("Escribe un correo válido.")
  .max(120)
  .transform((correo) => correo.toLowerCase());

export const esquemaInvitarPersonal = z.object({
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
});

export type InvitarPersonal = z.infer<typeof esquemaInvitarPersonal>;
export type InvitarAdmin = z.infer<typeof esquemaInvitarAdmin>;
export type Persona = z.infer<typeof esquemaPersona>;
