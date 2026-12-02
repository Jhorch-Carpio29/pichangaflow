import type { SesionActual } from "../../application/casos-de-uso/acceso/sesion";
import type { Dependencias, DireccionDe } from "../../application/dependencias";
import type { VerificadorBaseDatos } from "../../application/puertos/verificador-base-datos";

/** Lo que el punto de entrada entrega a la capa HTTP. */
export type OpcionesApp<Env extends object> = {
  verificadorPara: (entorno: Env) => VerificadorBaseDatos;
  abrirDependencias: (entorno: Env) => Dependencias;
  confiaHostReenviado: (entorno: Env) => boolean;
};

type VariablesApp = {
  deps: Dependencias;
  sesion: SesionActual;
  subdominio: string | null;
  ip: string;
  /** En local no hay HTTPS, por eso la cookie no puede ser `Secure`. */
  cookieSegura: boolean;
  direccionDe: DireccionDe;
};

export type EntornoApp<Env extends object> = { Bindings: Env; Variables: VariablesApp };
