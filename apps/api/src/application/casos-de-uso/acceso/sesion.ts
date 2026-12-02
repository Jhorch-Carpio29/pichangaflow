import { SUBDOMINIO_ADMIN, type Rol } from "@pichangaflow/shared";
import { rolEn, type Usuario } from "../../../domain/acceso/reglas";
import type { Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";
import { obtenerEmpresaActual } from "../empresas/consultar-empresas";

export type SesionActual = { usuario: Usuario; rol: Rol; empresa: Empresa | null };

type Deps = Pick<Dependencias, "sesiones" | "tokens" | "empresas" | "membresias">;

const SIN_SESION = "Tu sesión terminó. Ingresa de nuevo.";

/** Calcula el rol de un usuario en la dirección de la petición. */
export async function resolverRol(usuario: Usuario, subdominio: string | null, deps: Pick<Deps, "empresas" | "membresias">) {
  if (!subdominio || subdominio === SUBDOMINIO_ADMIN) {
    return { rol: rolEn(usuario, subdominio, null), empresa: null };
  }

  const empresa = await obtenerEmpresaActual(subdominio, deps);
  const membresia = await deps.membresias.buscar(usuario.id, empresa.id);

  return { rol: rolEn(usuario, subdominio, membresia), empresa };
}

/** Devuelve la sesión válida en esta dirección, o falla. La sesión nunca sirve en otra dirección. */
export async function obtenerSesion(token: string | undefined, subdominio: string | null, deps: Deps, ahora = new Date()): Promise<SesionActual> {
  const guardada = token ? await deps.sesiones.buscarVigente(await deps.tokens.huella(token), ahora) : null;

  if (!guardada || guardada.ambito !== subdominio) throw new ErrorDeNegocio("no_autenticado", SIN_SESION);

  const { rol, empresa } = await resolverRol(guardada.usuario, subdominio, deps);

  if (!rol) throw new ErrorDeNegocio("no_autenticado", SIN_SESION);

  return { usuario: guardada.usuario, rol, empresa };
}

export function exigirRol(sesion: SesionActual, roles: readonly Rol[]): void {
  if (!roles.includes(sesion.rol)) {
    throw new ErrorDeNegocio("sin_permiso", "No tienes permiso para esta acción.");
  }
}

export async function cerrarSesion(token: string | undefined, deps: Pick<Dependencias, "sesiones" | "tokens">): Promise<void> {
  if (token) await deps.sesiones.eliminar(await deps.tokens.huella(token));
}

export async function cerrarTodasLasSesiones(usuarioId: string, deps: Pick<Dependencias, "sesiones">): Promise<void> {
  await deps.sesiones.eliminarDeUsuario(usuarioId);
}
