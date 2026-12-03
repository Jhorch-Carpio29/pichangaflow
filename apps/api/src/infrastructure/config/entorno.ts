import type { CubetaR2 } from "../archivos/almacen-r2";
import type { EspacioKV } from "../cache/cache-kv";

/** Variables y secretos que Cloudflare entrega al Worker. */
export type Entorno = {
  /** Conexión directa a Neon. En local va en `.dev.vars`; en producción es un secreto. */
  DATABASE_URL?: string;
  /** Pool de conexiones a la base de control, solo en producción. */
  HYPERDRIVE?: { connectionString: string };
  /** Solo en local: permite leer el host que reenvía el front. */
  CONFIAR_HOST_REENVIADO?: string;
  RESEND_API_KEY?: string;
  /** Remitente de los correos, por ejemplo `PichangaFlow <no-responder@pichangaflow.online>`. */
  CORREO_REMITENTE?: string;
  TURNSTILE_SECRET_KEY?: string;
  /** Bucket R2 de imágenes. `wrangler dev` lo simula en local. */
  ARCHIVOS?: CubetaR2;
  /** Workers KV con la copia pública de cada complejo. */
  CONFIG?: EspacioKV;
};

/** Configuración ya validada que usan los adaptadores. */
export type Configuracion = {
  /** Para las consultas de la base de control: Hyperdrive si existe. */
  cadenaControl: string;
  /** Para crear y migrar las bases de empresa: siempre la conexión directa. */
  cadenaDirecta: string;
  esLocal: boolean;
  resend: { clave: string; remitente: string } | null;
  secretoTurnstile: string | null;
  /** `null` solo en pruebas y scripts: se usan versiones en memoria. */
  cubeta: CubetaR2 | null;
  espacioKV: EspacioKV | null;
};

/** Configuración de desarrollo: una sola conexión, correo en consola y sin Turnstile. */
export function configuracionLocal(cadena: string): Configuracion {
  return { cadenaControl: cadena, cadenaDirecta: cadena, esLocal: true, resend: null, secretoTurnstile: null, cubeta: null, espacioKV: null };
}

export function esEntornoLocal(entorno: Entorno): boolean {
  return entorno.CONFIAR_HOST_REENVIADO === "si";
}

/** Conexión para el chequeo de salud. Avisa, sin mostrar valores, si no hay ninguna. */
export function leerCadenaDeControl(entorno: Entorno): string | undefined {
  const cadena = entorno.HYPERDRIVE?.connectionString ?? entorno.DATABASE_URL;

  if (!cadena) console.error("Falta configurar DATABASE_URL");

  return cadena;
}

/**
 * Lee y valida la configuración. Fuera de local, la falta de un secreto detiene la petición:
 * es mejor fallar que enviar correos falsos o aceptar formularios sin verificación anti-bots.
 */
export function leerConfiguracion(entorno: Entorno): Configuracion {
  const esLocal = esEntornoLocal(entorno);
  const faltantes = ["DATABASE_URL", "ARCHIVOS", "CONFIG", ...(esLocal ? [] : ["RESEND_API_KEY", "CORREO_REMITENTE", "TURNSTILE_SECRET_KEY"])].filter(
    (nombre) => !entorno[nombre as keyof Entorno],
  );

  if (faltantes.length > 0) throw new Error(`Falta configurar: ${faltantes.join(", ")}`);

  const cadenaDirecta = entorno.DATABASE_URL as string;

  return {
    cadenaControl: entorno.HYPERDRIVE?.connectionString ?? cadenaDirecta,
    cadenaDirecta,
    esLocal,
    resend: entorno.RESEND_API_KEY && entorno.CORREO_REMITENTE ? { clave: entorno.RESEND_API_KEY, remitente: entorno.CORREO_REMITENTE } : null,
    secretoTurnstile: entorno.TURNSTILE_SECRET_KEY ?? null,
    cubeta: entorno.ARCHIVOS ?? null,
    espacioKV: entorno.CONFIG ?? null,
  };
}
