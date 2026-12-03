import { ErrorDeNegocio } from "../../../domain/errores";
import type { Dependencias } from "../../dependencias";

/** Frena a los bots en registro, ingreso y recuperación (RF-ACC-01). */
export async function exigirHumano(token: string | undefined, ip: string, deps: Pick<Dependencias, "humano">): Promise<void> {
  if (!(await deps.humano.esHumano(token, ip))) {
    throw new ErrorDeNegocio("verificacion_fallida", "No pudimos verificar que eres una persona. Vuelve a intentarlo.");
  }
}
