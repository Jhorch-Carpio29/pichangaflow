import type { CubetaR2 } from "../archivos/almacen-r2";
import type { EspacioKV } from "../cache/cache-kv";
import type { ColaCorreos } from "../correo/cola-correos";
import type { EspacioSalas } from "../en-vivo/sala-empresa";
import type { EnlaceIA } from "../ia/asistente-workers-ai";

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
  /** Cola de correos (Cloudflare Queues), solo en producción. Sin ella, el correo se envía directo. */
  CORREOS?: ColaCorreos;
  TURNSTILE_SECRET_KEY?: string;
  /** Bucket R2 de imágenes. `wrangler dev` lo simula en local. */
  ARCHIVOS?: CubetaR2;
  /** Workers KV con la copia pública de cada complejo. */
  CONFIG?: EspacioKV;
  /** Salas en vivo (Durable Object `SalaEmpresa`). `wrangler dev` las corre en local. */
  SALA_EMPRESA?: EspacioSalas;
  /** Upstash Redis: candado rápido y caché corta. Sin él, la base de datos decide sola (más lento). */
  UPSTASH_REDIS_REST_URL?: string;
  UPSTASH_REDIS_REST_TOKEN?: string;
  /** Dominio público para los enlaces de las tareas programadas. Sin él, el front local. */
  DOMINIO_APP?: string;
  /** Workers AI del chatbot. Solo en producción: en local consumiría la cuota gratis. */
  AI?: EnlaceIA;
  /** Nombre del AI Gateway (caché, límites y registro de la IA). Opcional. */
  AI_GATEWAY?: string;
  /** Claves de las APIs de DNI y RUC (RF-EXT-01/02). Opcionales: sin ellas se escribe a mano. */
  DECOLECTA_TOKEN?: string;
  APIPERU_TOKEN?: string;
  FACTILIZA_TOKEN?: string;
};

/** Configuración ya validada que usan los adaptadores. */
export type Configuracion = {
  /** Para las consultas de la base de control: Hyperdrive si existe. */
  cadenaControl: string;
  /** Para crear y migrar las bases de empresa: siempre la conexión directa. */
  cadenaDirecta: string;
  esLocal: boolean;
  resend: { clave: string; remitente: string } | null;
  colaCorreos: ColaCorreos | null;
  secretoTurnstile: string | null;
  /** `null` solo en pruebas y scripts: se usan versiones en memoria. */
  cubeta: CubetaR2 | null;
  espacioKV: EspacioKV | null;
  salas: EspacioSalas | null;
  redis: { url: string; token: string } | null;
  ia: { enlace: EnlaceIA; gateway: string | null } | null;
  documentos: { decolecta?: string; apiperu?: string; factiliza?: string };
};

/** Configuración de desarrollo: una sola conexión, correo en consola y sin Turnstile. */
export function configuracionLocal(cadena: string): Configuracion {
  return { cadenaControl: cadena, cadenaDirecta: cadena, esLocal: true, resend: null, colaCorreos: null, secretoTurnstile: null, cubeta: null, espacioKV: null, salas: null, redis: null, ia: null, documentos: {} };
}

/** Dirección de cada complejo para los correos de las tareas programadas, que no tienen una petición de donde sacarla. */
export function direccionParaTareas(entorno: Entorno): (subdominio: string) => string {
  const dominio = entorno.DOMINIO_APP;
  return dominio ? (subdominio) => `https://${subdominio}.${dominio}` : (subdominio) => `http://${subdominio}.localhost:3000`;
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
  const faltantes = ["DATABASE_URL", "ARCHIVOS", "CONFIG", "SALA_EMPRESA", ...(esLocal ? [] : ["RESEND_API_KEY", "CORREO_REMITENTE", "TURNSTILE_SECRET_KEY"])].filter(
    (nombre) => !entorno[nombre as keyof Entorno],
  );

  if (faltantes.length > 0) throw new Error(`Falta configurar: ${faltantes.join(", ")}`);

  const cadenaDirecta = entorno.DATABASE_URL as string;

  return {
    cadenaControl: entorno.HYPERDRIVE?.connectionString ?? cadenaDirecta,
    cadenaDirecta,
    esLocal,
    resend: entorno.RESEND_API_KEY && entorno.CORREO_REMITENTE ? { clave: entorno.RESEND_API_KEY, remitente: entorno.CORREO_REMITENTE } : null,
    colaCorreos: entorno.CORREOS ?? null,
    secretoTurnstile: entorno.TURNSTILE_SECRET_KEY ?? null,
    cubeta: entorno.ARCHIVOS ?? null,
    espacioKV: entorno.CONFIG ?? null,
    salas: entorno.SALA_EMPRESA ?? null,
    redis: entorno.UPSTASH_REDIS_REST_URL && entorno.UPSTASH_REDIS_REST_TOKEN ? { url: entorno.UPSTASH_REDIS_REST_URL, token: entorno.UPSTASH_REDIS_REST_TOKEN } : null,
    ia: entorno.AI ? { enlace: entorno.AI, gateway: entorno.AI_GATEWAY ?? null } : null,
    documentos: { decolecta: entorno.DECOLECTA_TOKEN, apiperu: entorno.APIPERU_TOKEN, factiliza: entorno.FACTILIZA_TOKEN },
  };
}
