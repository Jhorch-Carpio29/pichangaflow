import type { OpenAPIHono } from "@hono/zod-openapi";
import { esClaveSegura } from "../../../domain/complejo/imagenes";
import type { EntornoApp } from "../contexto";

const PREFIJO = "/api/archivos/";

/** Cada archivo tiene un nombre nuevo al subirse, así que se puede guardar en caché un año. */
export const SEGUNDOS_ARCHIVO = 31_536_000;
const CACHE_LARGA = `public, max-age=${SEGUNDOS_ARCHIVO}, immutable`;

/** Sirve logos, fotos y QR. Solo responde claves con la forma que crea el sistema. */
export function registrarRutaArchivos<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  app.get(`${PREFIJO}*`, async (c) => {
    const clave = new URL(c.req.url).pathname.slice(PREFIJO.length);
    const archivo = esClaveSegura(clave) ? await c.get("deps").archivos.leer(clave) : null;

    if (!archivo) return c.json({ codigo: "no_encontrado", mensaje: "No encontramos esa imagen." }, 404);

    return c.body(archivo.cuerpo as ReadableStream, 200, {
      "content-type": archivo.tipo,
      "cache-control": CACHE_LARGA,
      "x-content-type-options": "nosniff",
    });
  });
}
