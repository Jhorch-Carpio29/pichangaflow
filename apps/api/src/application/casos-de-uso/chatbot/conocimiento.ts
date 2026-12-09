import { LIMITES_CHATBOT, type Ficha, type FichaGuardada } from "@pichangaflow/shared";
import type { Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";

type Deps = Pick<Dependencias, "conocimientoDe">;

const NO_EXISTE = "Esa ficha ya no existe.";

/** Base de conocimiento del chatbot (RF-CFG-12): solo el admin de la empresa. */
export function listarFichas(empresa: Empresa, deps: Deps): Promise<FichaGuardada[]> {
  return deps.conocimientoDe(empresa).listar();
}

export async function crearFicha(ficha: Ficha, empresa: Empresa, deps: Deps): Promise<FichaGuardada> {
  const repositorio = deps.conocimientoDe(empresa);
  if ((await repositorio.contar()) >= LIMITES_CHATBOT.fichas) {
    throw new ErrorDeNegocio("limite_alcanzado", `Puedes tener como máximo ${LIMITES_CHATBOT.fichas} fichas. Borra o junta alguna.`);
  }
  return repositorio.crear(ficha);
}

export async function editarFicha(id: string, ficha: Ficha, empresa: Empresa, deps: Deps): Promise<FichaGuardada> {
  const guardada = await deps.conocimientoDe(empresa).actualizar(id, ficha);
  if (!guardada) throw new ErrorDeNegocio("recurso_no_encontrado", NO_EXISTE);
  return guardada;
}

export async function borrarFicha(id: string, empresa: Empresa, deps: Deps): Promise<void> {
  if (!(await deps.conocimientoDe(empresa).borrar(id))) throw new ErrorDeNegocio("recurso_no_encontrado", NO_EXISTE);
}
