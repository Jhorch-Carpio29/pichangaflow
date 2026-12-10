import type { Redis } from "@upstash/redis/cloudflare";
import type { CacheExterna, LimiteConsultas } from "../../application/puertos/externos";
import type { EspacioKV } from "../cache/cache-kv";

/** KV pide al menos 60 segundos de vida. */
const MINIMO_KV = 60;

/** Respuestas externas en Workers KV: se leen desde el borde más cercano. Si KV falla, se consulta afuera. */
export class CacheExternaKV implements CacheExterna {
  constructor(private readonly espacio: EspacioKV) {}

  async leer(clave: string): Promise<unknown> {
    try {
      return await this.espacio.get(`externo:${clave}`, "json");
    } catch (error) {
      console.error("KV no respondió al leer una consulta externa", error);
      return null;
    }
  }

  async guardar(clave: string, valor: unknown, segundos: number): Promise<void> {
    try {
      await this.espacio.put(`externo:${clave}`, JSON.stringify(valor), { expirationTtl: Math.max(segundos, MINIMO_KV) });
    } catch (error) {
      console.error("KV no respondió al guardar una consulta externa", error);
    }
  }
}

/** Para pruebas y local: guarda con su vencimiento. */
export class CacheExternaEnMemoria implements CacheExterna {
  readonly valores = new Map<string, { valor: unknown; vence: number }>();

  constructor(private readonly ahora: () => number = Date.now) {}

  async leer(clave: string): Promise<unknown> {
    const guardado = this.valores.get(clave);
    return guardado && guardado.vence > this.ahora() ? guardado.valor : null;
  }

  async guardar(clave: string, valor: unknown, segundos: number): Promise<void> {
    this.valores.set(clave, { valor, vence: this.ahora() + segundos * 1000 });
  }
}

/** Contador diario en Redis (`INCR` + `EXPIRE`). Si Redis no responde, deja pasar: la consulta no es crítica. */
export class LimiteConsultasRedis implements LimiteConsultas {
  constructor(private readonly redis: Redis) {}

  async contar(clave: string, limite: number, segundos: number): Promise<boolean> {
    try {
      const usadas = await this.redis.incr(clave);
      if (usadas === 1) await this.redis.expire(clave, segundos);
      return usadas <= limite;
    } catch (error) {
      console.error("Redis no respondió al contar una consulta; se deja pasar", error);
      return true;
    }
  }
}

/** Sin Redis (local): cuenta en memoria del Worker. */
export class LimiteConsultasEnMemoria implements LimiteConsultas {
  readonly usadas = new Map<string, number>();

  async contar(clave: string, limite: number): Promise<boolean> {
    const usadas = (this.usadas.get(clave) ?? 0) + 1;
    this.usadas.set(clave, usadas);
    return usadas <= limite;
  }
}
