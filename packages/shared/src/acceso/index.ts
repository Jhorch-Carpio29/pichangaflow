import { z } from "zod";

const esquemaCorreo = z
  .email("Escribe un correo válido.")
  .max(120)
  .transform((correo) => correo.toLowerCase());

const esquemaClaveNueva = z.string().min(8, "La contraseña debe tener al menos 8 caracteres.").max(200);

export const esquemaNombrePersona = z.string().trim().min(2, "Escribe el nombre completo.").max(80, "Usa como máximo 80 caracteres.");

export const esquemaRolPersonal = z.enum(["admin_empresa", "cajero", "garitero"]);

export const esquemaRol = z.enum(["admin_global", "admin_empresa", "cajero", "garitero", "cliente"]);

export const esquemaTipoEnlace = z.enum(["invitacion", "confirmacion", "recuperacion", "cambio_correo"]);

export const esquemaIngreso = z.object({
  correo: esquemaCorreo,
  clave: z.string().min(1, "Escribe tu contraseña.").max(200),
});

export const esquemaRegistro = z.object({
  nombre: esquemaNombrePersona,
  correo: esquemaCorreo,
  clave: esquemaClaveNueva,
  aceptaDatos: z.literal(true, "Debes aceptar los términos y el tratamiento de tus datos personales."),
});

export const esquemaRecuperar = z.object({ correo: esquemaCorreo });

export const esquemaUsarEnlace = z.object({
  token: z.string().min(1).max(200),
  clave: esquemaClaveNueva.optional(),
});

export const esquemaEnlace = z.object({ tipo: esquemaTipoEnlace, correo: z.string() });

export const esquemaUsuarioSesion = z.object({
  /** Para reconocer en vivo los avisos dirigidos a esta persona. */
  id: z.uuid(),
  nombre: z.string(),
  correo: z.string(),
  rol: esquemaRol,
  correoConfirmado: z.boolean(),
});

/** Forma común de los errores del back. El mensaje siempre se puede mostrar al usuario. */
export const esquemaErrorApi = z.object({ codigo: z.string(), mensaje: z.string() });

export type Ingreso = z.infer<typeof esquemaIngreso>;
export type Registro = z.infer<typeof esquemaRegistro>;
export type UsarEnlace = z.infer<typeof esquemaUsarEnlace>;
export type Rol = z.infer<typeof esquemaRol>;
export type RolPersonal = z.infer<typeof esquemaRolPersonal>;
export type TipoEnlace = z.infer<typeof esquemaTipoEnlace>;
export type UsuarioSesion = z.infer<typeof esquemaUsuarioSesion>;
