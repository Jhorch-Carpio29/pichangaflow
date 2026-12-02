import type { Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";

type Deps = Pick<Dependencias, "empresas">;

const NO_ENCONTRADA = "No encontramos este complejo.";

export async function obtenerEmpresa(id: string, deps: Deps): Promise<Empresa> {
  const empresa = await deps.empresas.buscarPorId(id);

  if (!empresa) throw new ErrorDeNegocio("empresa_no_encontrada", NO_ENCONTRADA);

  return empresa;
}

/** Devuelve la empresa de un subdominio, solo si atiende al público. */
export async function obtenerEmpresaActual(subdominio: string | null, deps: Deps): Promise<Empresa> {
  const empresa = subdominio ? await deps.empresas.buscarPorSubdominio(subdominio) : null;

  if (!empresa || empresa.estado === "preparando" || empresa.estado === "con_error") {
    throw new ErrorDeNegocio("empresa_no_encontrada", NO_ENCONTRADA);
  }

  if (empresa.estado === "suspendida") {
    throw new ErrorDeNegocio("empresa_suspendida", `${empresa.nombre} no está disponible por ahora.`);
  }

  return empresa;
}
