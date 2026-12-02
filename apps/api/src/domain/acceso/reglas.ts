const MAX_INTENTOS_FALLIDOS = 5;
export const VENTANA_BLOQUEO_MS = 15 * 60 * 1_000;
export const DURACION_SESION_MS = 12 * 60 * 60 * 1_000;

export type Usuario = {
  id: string;
  correo: string;
  nombre: string;
  hashClave: string;
  esAdminGlobal: boolean;
};

export function estaBloqueado(intentosFallidos: number): boolean {
  return intentosFallidos >= MAX_INTENTOS_FALLIDOS;
}
