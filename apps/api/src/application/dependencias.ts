import type { GeneradorTokens, HashContrasenas, RegistroIntentos, RepositorioSesiones, RepositorioUsuarios } from "./puertos/acceso";
import type { AprovisionadorBases, Auditoria, RepositorioEmpresas, RepositorioPlanes } from "./puertos/empresas";

/** Todo lo que los casos de uso necesitan del exterior. */
export type Dependencias = {
  usuarios: RepositorioUsuarios;
  sesiones: RepositorioSesiones;
  intentos: RegistroIntentos;
  hash: HashContrasenas;
  tokens: GeneradorTokens;
  empresas: RepositorioEmpresas;
  planes: RepositorioPlanes;
  aprovisionador: AprovisionadorBases;
  auditoria: Auditoria;
  /** Libera las conexiones abiertas para la petición. */
  cerrar(): Promise<void>;
};
