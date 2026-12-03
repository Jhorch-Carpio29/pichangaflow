import type {
  EnviadorCorreos,
  GeneradorTokens,
  HashContrasenas,
  RegistroIntentos,
  RepositorioEnlaces,
  RepositorioMembresias,
  RepositorioSesiones,
  RepositorioUsuarios,
  VerificadorHumano,
} from "./puertos/acceso";
import type { AprovisionadorBases, Auditoria, RepositorioEmpresas, RepositorioPlanes } from "./puertos/empresas";

/** Todo lo que los casos de uso necesitan del exterior. */
export type Dependencias = {
  usuarios: RepositorioUsuarios;
  sesiones: RepositorioSesiones;
  membresias: RepositorioMembresias;
  enlaces: RepositorioEnlaces;
  intentos: RegistroIntentos;
  hash: HashContrasenas;
  tokens: GeneradorTokens;
  correo: EnviadorCorreos;
  humano: VerificadorHumano;
  empresas: RepositorioEmpresas;
  planes: RepositorioPlanes;
  aprovisionador: AprovisionadorBases;
  auditoria: Auditoria;
  /** Libera las conexiones abiertas para la petición. */
  cerrar(): Promise<void>;
};

/** Arma la dirección web de una empresa (o del panel global) para los enlaces de los correos. */
export type DireccionDe = (subdominio: string) => string;
