import { drizzle } from "drizzle-orm/postgres-js";
import type { Dependencias } from "../application/dependencias";
import { AprovisionadorPostgres } from "./base-de-datos/aprovisionador-postgres";
import { abrirConexion } from "./base-de-datos/conexion";
import { EnlacesPostgres, IntentosPostgres, MembresiasPostgres, SesionesPostgres, UsuariosPostgres } from "./base-de-datos/repositorios-acceso";
import { AuditoriaPostgres, EmpresasPostgres, PlanesPostgres } from "./base-de-datos/repositorios-empresas";
import type { Configuracion } from "./config/entorno";
import { CorreoConsola } from "./correo/correo-consola";
import { CorreoResend } from "./correo/correo-resend";
import { HashPbkdf2 } from "./seguridad/hash-pbkdf2";
import { TokensSeguros } from "./seguridad/tokens";
import { TurnstileCloudflare, VerificacionDesactivada } from "./seguridad/turnstile";

/** Une los adaptadores reales según la configuración. Las pruebas unitarias usan dobles en su lugar. */
export function abrirDependencias(configuracion: Configuracion): Dependencias {
  const sql = abrirConexion(configuracion.cadenaControl);
  const db = drizzle(sql);
  const { resend, secretoTurnstile } = configuracion;

  return {
    usuarios: new UsuariosPostgres(db),
    sesiones: new SesionesPostgres(db),
    membresias: new MembresiasPostgres(db),
    enlaces: new EnlacesPostgres(db),
    intentos: new IntentosPostgres(db),
    hash: new HashPbkdf2(),
    tokens: new TokensSeguros(),
    correo: resend ? new CorreoResend(resend.clave, resend.remitente) : new CorreoConsola(),
    humano: secretoTurnstile ? new TurnstileCloudflare(secretoTurnstile) : new VerificacionDesactivada(),
    empresas: new EmpresasPostgres(db),
    planes: new PlanesPostgres(db),
    aprovisionador: new AprovisionadorPostgres(configuracion.cadenaDirecta),
    auditoria: new AuditoriaPostgres(db),
    cerrar: () => sql.end({ timeout: 5 }),
  };
}
