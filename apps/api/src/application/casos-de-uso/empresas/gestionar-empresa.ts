import type { EditarEmpresa, EstadoEmpresa } from "@pichangaflow/shared";
import { validarTransicion, type Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";
import { obtenerEmpresa } from "./consultar-empresas";

type Deps = Pick<Dependencias, "empresas" | "planes" | "auditoria">;

type Actor = { usuarioId: string; ip: string };

export async function editarEmpresa(id: string, cambios: EditarEmpresa, actor: Actor, deps: Deps): Promise<Empresa> {
  const antes = await obtenerEmpresa(id, deps);

  if (cambios.planId) {
    const planes = await deps.planes.listar();
    if (!planes.some((plan) => plan.id === cambios.planId)) {
      throw new ErrorDeNegocio("plan_no_encontrado", "El plan elegido no existe.");
    }
  }

  const despues = await deps.empresas.actualizar(id, cambios);

  await deps.auditoria.registrar({ ...actor, accion: "empresa.edicion", antes, despues });

  return despues;
}

async function cambiarEstado(id: string, estado: EstadoEmpresa, accion: string, actor: Actor, deps: Deps) {
  const antes = await obtenerEmpresa(id, deps);

  validarTransicion(antes.estado, estado);

  const despues = await deps.empresas.cambiarEstado(id, estado);

  await deps.auditoria.registrar({ ...actor, accion, antes, despues });

  return despues;
}

export function suspenderEmpresa(id: string, actor: Actor, deps: Deps): Promise<Empresa> {
  return cambiarEstado(id, "suspendida", "empresa.suspension", actor, deps);
}

export function reactivarEmpresa(id: string, actor: Actor, deps: Deps): Promise<Empresa> {
  return cambiarEstado(id, "activa", "empresa.reactivacion", actor, deps);
}
