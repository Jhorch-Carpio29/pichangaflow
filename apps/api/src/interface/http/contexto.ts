import type { Dependencias } from "../../application/dependencias";
import type { VerificadorBaseDatos } from "../../application/puertos/verificador-base-datos";
import type { Usuario } from "../../domain/acceso/reglas";

/** Lo que el punto de entrada entrega a la capa HTTP. */
export type OpcionesApp<Env extends object> = {
  verificadorPara: (entorno: Env) => VerificadorBaseDatos;
  abrirDependencias: (entorno: Env) => Dependencias;
  confiaHostReenviado: (entorno: Env) => boolean;
};

type VariablesApp = {
  deps: Dependencias;
  usuario: Usuario;
  subdominio: string | null;
  ip: string;
  /** En local no hay HTTPS, por eso la cookie no puede ser `Secure`. */
  cookieSegura: boolean;
};

export type EntornoApp<Env extends object> = { Bindings: Env; Variables: VariablesApp };
