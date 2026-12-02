import { drizzle } from "drizzle-orm/postgres-js";
import type { Dependencias } from "../application/dependencias";
import { AprovisionadorPostgres } from "./base-de-datos/aprovisionador-postgres";
import { abrirConexion } from "./base-de-datos/conexion";
import { IntentosPostgres, SesionesPostgres, UsuariosPostgres } from "./base-de-datos/repositorios-acceso";
import { AuditoriaPostgres, EmpresasPostgres, PlanesPostgres } from "./base-de-datos/repositorios-empresas";
import { HashPbkdf2 } from "./seguridad/hash-pbkdf2";
import { TokensSeguros } from "./seguridad/tokens";

/** Une los adaptadores reales. Las pruebas unitarias usan dobles en su lugar. */
export function abrirDependencias(cadena: string): Dependencias {
  const sql = abrirConexion(cadena);
  const db = drizzle(sql);

  return {
    usuarios: new UsuariosPostgres(db),
    sesiones: new SesionesPostgres(db),
    intentos: new IntentosPostgres(db),
    hash: new HashPbkdf2(),
    tokens: new TokensSeguros(),
    empresas: new EmpresasPostgres(db),
    planes: new PlanesPostgres(db),
    aprovisionador: new AprovisionadorPostgres(cadena, sql),
    auditoria: new AuditoriaPostgres(db),
    cerrar: () => sql.end({ timeout: 5 }),
  };
}
