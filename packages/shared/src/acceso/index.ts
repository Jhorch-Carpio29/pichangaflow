import { z } from "zod";

export const esquemaIngreso = z.object({
  correo: z.email("Escribe un correo válido.").transform((correo) => correo.toLowerCase()),
  clave: z.string().min(1, "Escribe tu contraseña.").max(200),
});

export const esquemaUsuarioSesion = z.object({ nombre: z.string(), correo: z.string() });

/** Forma común de los errores del back. El mensaje siempre se puede mostrar al usuario. */
export const esquemaErrorApi = z.object({ codigo: z.string(), mensaje: z.string() });

export type Ingreso = z.infer<typeof esquemaIngreso>;
export type UsuarioSesion = z.infer<typeof esquemaUsuarioSesion>;
