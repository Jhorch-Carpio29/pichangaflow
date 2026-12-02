import type { Usuario } from "../../../domain/acceso/reglas";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";

type Deps = Pick<Dependencias, "sesiones" | "tokens">;

/** Devuelve el Admin Global dueño del token, o falla si la sesión no es válida. */
export async function exigirAdminGlobal(token: string | undefined, deps: Deps, ahora = new Date()): Promise<Usuario> {
  const usuario = token ? await deps.sesiones.buscarUsuarioVigente(await deps.tokens.huella(token), ahora) : null;

  if (!usuario?.esAdminGlobal) {
    throw new ErrorDeNegocio("no_autenticado", "Tu sesión terminó. Ingresa de nuevo.");
  }

  return usuario;
}

export async function cerrarSesion(token: string | undefined, deps: Deps): Promise<void> {
  if (token) await deps.sesiones.eliminar(await deps.tokens.huella(token));
}
