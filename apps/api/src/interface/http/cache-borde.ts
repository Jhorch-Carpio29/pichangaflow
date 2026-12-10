import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import type { EntornoApp } from "./contexto";

/** Lo que usamos de la Cache API de Cloudflare (`caches.default`). */
export type AlmacenBorde = {
  match(pedido: Request): Promise<Response | undefined>;
  put(pedido: Request, respuesta: Response): Promise<void>;
};

/** La caché del centro de datos de Cloudflare; en Node y en pruebas no existe. */
export function almacenDeCloudflare(): AlmacenBorde | null {
  const global = globalThis as { caches?: { default?: AlmacenBorde } };
  return global.caches?.default ?? null;
}

/** Las claves no dependen del host real: así no se mezclan con otras zonas ni con cookies. */
const BASE = "https://cache.pichangaflow.interno/";

/** Deja el guardado en segundo plano si el Worker lo permite; si no, lo espera. */
async function enSegundoPlano(c: Context, tarea: Promise<void>) {
  try {
    c.executionCtx.waitUntil(tarea);
  } catch {
    await tarea;
  }
}

/**
 * Caché 3 de la arquitectura en el borde: busca la respuesta en la caché del centro de datos
 * más cercano y, si no está, la arma y la guarda. Solo guarda respuestas 200 sin cookies, y
 * cada respuesta dice `x-cache: HIT` o `MISS` para comprobarlo (por ejemplo, en la prueba de carga).
 */
export function cacheDelBorde<Env extends object>(
  claveDe: (c: Context<EntornoApp<Env>>) => string | null,
  segundos: number,
  almacen: () => AlmacenBorde | null = almacenDeCloudflare,
) {
  return createMiddleware<EntornoApp<Env>>(async (c, next) => {
    const cache = almacen();
    const clave = claveDe(c);
    const pedido = cache && clave ? new Request(BASE + clave) : null;

    const guardada = cache && pedido ? await cache.match(pedido) : undefined;
    if (guardada) {
      const respuesta = new Response(guardada.body, guardada);
      respuesta.headers.set("x-cache", "HIT");
      return respuesta;
    }

    await next();
    c.res = new Response(c.res.body, c.res);
    c.res.headers.set("x-cache", "MISS");

    if (!cache || !pedido || c.res.status !== 200 || c.res.headers.has("set-cookie")) return;
    const copia = new Response(c.res.clone().body, c.res);
    copia.headers.set("cache-control", `public, max-age=${segundos}`);
    copia.headers.delete("x-cache");
    await enSegundoPlano(c, cache.put(pedido, copia));
  });
}
