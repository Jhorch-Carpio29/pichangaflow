import { drizzle } from "drizzle-orm/postgres-js";
import type { Dependencias } from "../application/dependencias";
import { AprovisionadorPostgres } from "./base-de-datos/aprovisionador-postgres";
import { abrirConexion } from "./base-de-datos/conexion";
import { EnlacesPostgres, IntentosPostgres, MembresiasPostgres, SesionesPostgres, UsuariosPostgres } from "./base-de-datos/repositorios-acceso";
import { AuditoriaPostgres, EmpresasPostgres, PlanesPostgres } from "./base-de-datos/repositorios-empresas";
import { CorreoConsola } from "./correo/correo-consola";
import { HashPbkdf2 } from "./seguridad/hash-pbkdf2";
import { TokensSeguros } from "./seguridad/tokens";

/** Une los adaptadores reales. Las pruebas unitarias usan dobles en su lugar. */
export function abrirDependencias(cadena: string): Dependencias {
  const sql = abrirConexion(cadena);
  const db = drizzle(sql);

  return {
    usuarios: new UsuariosPostgres(db),
    sesiones: new SesionesPostgres(db),
    membresias: new MembresiasPostgres(db),
    enlaces: new EnlacesPostgres(db),
    intentos: new IntentosPostgres(db),
    hash: new HashPbkdf2(),
    tokens: new TokensSeguros(),
    correo: new CorreoConsola(),
    empresas: new EmpresasPostgres(db),
    planes: new PlanesPostgres(db),
    aprovisionador: new AprovisionadorPostgres(cadena, sql),
    auditoria: new AuditoriaPostgres(db),
    cerrar: () => sql.end({ timeout: 5 }),
  };
}
