import type { CrearEmpresa } from "@pichangaflow/shared";
import { nombreDeBase, type Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";
import { obtenerEmpresa } from "./consultar-empresas";

type Deps = Pick<Dependencias, "empresas" | "planes" | "aprovisionador" | "auditoria">;

type Actor = { usuarioId: string; ip: string };

async function prepararBase(empresa: Empresa, actor: Actor, deps: Deps): Promise<Empresa> {
  try {
    await deps.aprovisionador.preparar(empresa);
  } catch (error) {
    console.error("Falló la preparación de la base", empresa.id, error);
    const conError = await deps.empresas.cambiarEstado(empresa.id, "con_error");
    await deps.auditoria.registrar({ ...actor, accion: "empresa.alta_fallida", despues: conError });
    return conError;
  }

  return deps.empresas.cambiarEstado(empresa.id, "activa");
}

export async function crearEmpresa(datos: CrearEmpresa, actor: Actor, deps: Deps): Promise<Empresa> {
  const planes = await deps.planes.listar();

  if (!planes.some((plan) => plan.id === datos.planId)) {
    throw new ErrorDeNegocio("plan_no_encontrado", "El plan elegido no existe.");
  }

  const empresa = await deps.empresas.crear({
    ...datos,
    colorMarca: datos.colorMarca ?? null,
    nombreBase: nombreDeBase(datos.subdominio),
  });
  const resultado = await prepararBase(empresa, actor, deps);

  await deps.auditoria.registrar({ ...actor, accion: "empresa.alta", despues: resultado });

  return resultado;
}

export async function reintentarAlta(id: string, actor: Actor, deps: Deps): Promise<Empresa> {
  const empresa = await obtenerEmpresa(id, deps);

  if (empresa.estado !== "con_error") {
    throw new ErrorDeNegocio("transicion_invalida", "Solo se puede reintentar un alta con error.");
  }

  const resultado = await prepararBase(empresa, actor, deps);

  await deps.auditoria.registrar({ ...actor, accion: "empresa.reintento_alta", antes: empresa, despues: resultado });

  return resultado;
}
