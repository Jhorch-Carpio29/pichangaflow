import type { Usuario } from "../../../domain/acceso/reglas";
import type { Empresa } from "../../../domain/empresa/empresa";
import type { Dependencias } from "../../dependencias";

/** Quién hace el cambio y en qué empresa. */
export type Contexto = { empresa: Empresa; usuario: Usuario };

/** Cada cambio de configuración queda en la auditoría de la empresa (FR-020) y renueva la copia pública. */
export async function registrarCambio(
  { empresa, usuario }: Contexto,
  accion: string,
  cambio: { antes?: unknown; despues?: unknown },
  deps: Pick<Dependencias, "complejoDe" | "cachePublica">,
) {
  await deps.complejoDe(empresa).auditar({ usuarioId: usuario.id, accion, ...cambio });
  await deps.cachePublica.olvidar(empresa.id);
}
