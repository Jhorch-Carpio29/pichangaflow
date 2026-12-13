import { Redis } from "@upstash/redis/cloudflare";
import type { CacheDisponibilidad, CandadoHorarios } from "../../application/puertos/reservas";

/** La disponibilidad pública se guarda solo 2 segundos: protege la base en horas punta sin mostrar datos viejos. */
const SEGUNDOS_DISPONIBILIDAD = 2;

/**
 * Abre el cliente de Upstash. Redis es opcional: si sus datos están mal (por ejemplo, una URL
 * pegada con comillas), se avisa en los logs y la app sigue sin él, nunca se cae.
 */
export function abrirRedis(url: string, token: string): Redis | null {
  try {
    return new Redis({ url, token, retry: false });
  } catch (error) {
    console.error("Los datos de Upstash Redis no son válidos; se sigue sin Redis", error);
    return null;
  }
}

/**
 * Primer candado contra la sobreventa: `SET NX` con vencimiento. Si Redis no responde, deja pasar:
 * la restricción EXCLUDE de PostgreSQL sigue impidiendo reservas cruzadas (RNF-DIS-03).
 */
export class CandadoRedis implements CandadoHorarios {
  constructor(private readonly redis: Redis) {}

  async tomar(clave: string, duenio: string, segundos: number): Promise<boolean> {
    try {
      return (await this.redis.set(clave, duenio, { nx: true, ex: segundos })) === "OK";
    } catch (error) {
      console.error("Redis no respondió al tomar un candado; decide la base", error);
      return true;
    }
  }

  async soltar(clave: string, duenio: string): Promise<void> {
    try {
      if ((await this.redis.get<string>(clave)) === duenio) await this.redis.del(clave);
    } catch (error) {
      console.error("Redis no respondió al soltar un candado; vencerá solo", error);
    }
  }
}

/** Solo el mensaje del error: nunca la URL ni el token de Upstash. */
const motivo = (error: unknown) => (error instanceof Error ? error.message.slice(0, 200) : "error desconocido");

const claveDe = (empresaId: string, fecha: string) => `disponibilidad:${empresaId}:${fecha}`;

export class CacheDisponibilidadRedis implements CacheDisponibilidad {
  constructor(private readonly redis: Redis) {}

  async leer(empresaId: string, fecha: string): Promise<unknown> {
    try {
      return await this.redis.get(claveDe(empresaId, fecha));
    } catch (error) {
      console.error("Redis no respondió al leer la disponibilidad", motivo(error));
      return null;
    }
  }

  async guardar(empresaId: string, fecha: string, valor: unknown): Promise<void> {
    try {
      await this.redis.set(claveDe(empresaId, fecha), valor, { ex: SEGUNDOS_DISPONIBILIDAD });
    } catch (error) {
      console.error("Redis no respondió al guardar la disponibilidad", motivo(error));
      // Sin caché, la siguiente visita lee de la base.
    }
  }

  async olvidar(empresaId: string, fechas: readonly string[]): Promise<void> {
    if (fechas.length === 0) return;
    try {
      await this.redis.del(...fechas.map((fecha) => claveDe(empresaId, fecha)));
    } catch (error) {
      console.error("Redis no respondió al borrar la disponibilidad", motivo(error));
      // La caché vence sola en 2 segundos.
    }
  }
}

/** Sin Redis (local o pruebas): no hay candado rápido ni caché; la base decide y responde. */
export class SinCandado implements CandadoHorarios {
  async tomar(): Promise<boolean> {
    return true;
  }

  async soltar(): Promise<void> {}
}

export class SinCacheDisponibilidad implements CacheDisponibilidad {
  async leer(): Promise<unknown> {
    return null;
  }

  async guardar(): Promise<void> {}

  async olvidar(): Promise<void> {}
}
