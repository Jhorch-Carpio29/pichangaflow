import { SUBDOMINIO_ADMIN, type Rol, type RolPersonal, type TipoEnlace } from "@pichangaflow/shared";

const MAX_INTENTOS_FALLIDOS = 5;
export const VENTANA_BLOQUEO_MS = 15 * 60 * 1_000;
export const LARGO_MINIMO_CLAVE = 8;

const HORA_MS = 60 * 60 * 1_000;

/** Personal y administradores: 12 horas. Clientes: 30 días (RNF-SEG-03). */
export function duracionSesion(rol: Rol): number {
  return rol === "cliente" ? 30 * 24 * HORA_MS : 12 * HORA_MS;
}

export const VIGENCIA_ENLACE_MS: Record<TipoEnlace, number> = {
  invitacion: 7 * 24 * HORA_MS,
  confirmacion: 24 * HORA_MS,
  recuperacion: 30 * 60 * 1_000,
  cambio_correo: 24 * HORA_MS,
};

export type Usuario = {
  id: string;
  correo: string;
  nombre: string;
  /** Vacío mientras la persona no acepte su invitación. */
  hashClave: string | null;
  esAdminGlobal: boolean;
  correoConfirmado: boolean;
  dni: string | null;
  /** Celular del perfil: llena la reserva para que el complejo pueda escribirle. */
  celular?: string | null;
};

export type Membresia = { rol: RolPersonal; activa: boolean };

export function estaBloqueado(intentosFallidos: number): boolean {
  return intentosFallidos >= MAX_INTENTOS_FALLIDOS;
}

/**
 * El rol se decide por la dirección: el Admin Global solo existe en `admin.`,
 * y en un complejo la membresía activa da el rol de personal. Sin ella, es cliente.
 */
export function rolEn(usuario: Usuario, subdominio: string | null, membresia: Membresia | null): Rol | null {
  if (!subdominio) return null;
  if (subdominio === SUBDOMINIO_ADMIN) return usuario.esAdminGlobal ? "admin_global" : null;

  return membresia?.activa ? membresia.rol : "cliente";
}
