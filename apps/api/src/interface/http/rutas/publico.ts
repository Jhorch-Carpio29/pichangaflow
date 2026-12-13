import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { esquemaComplejoPublico, esquemaDisponibilidad, esquemaErrorApi } from "@pichangaflow/shared";
import { obtenerEmpresaActual } from "../../../application/casos-de-uso/empresas/consultar-empresas";
import { obtenerVistaPublica } from "../../../application/casos-de-uso/complejo/publico";
import { consultarDisponibilidad } from "../../../application/casos-de-uso/reservas/disponibilidad";
import type { EntornoApp } from "../contexto";

/** Medio minuto en el navegador y en el borde: un cambio del admin se ve en 30 s como máximo. */
export const SEGUNDOS_VISTA_PUBLICA = 30;
const CACHE_PUBLICA = `public, max-age=${SEGUNDOS_VISTA_PUBLICA}`;

const rutaComplejoPublico = createRoute({
  method: "get",
  path: "/api/publico/complejo",
  summary: "Perfil, fotos, horario y canchas del complejo, sin cuenta",
  responses: {
    200: { description: "Vista pública", content: { "application/json": { schema: esquemaComplejoPublico } } },
    404: { description: "Complejo no encontrado", content: { "application/json": { schema: esquemaErrorApi } } },
  },
});

const rutaDisponibilidad = createRoute({
  method: "get",
  path: "/api/publico/disponibilidad",
  summary: "Turnos de un día con precio y estado (libre, en proceso, reservado…), sin cuenta",
  request: { query: z.object({ fecha: z.iso.date("Indica la fecha como AAAA-MM-DD.") }) },
  responses: {
    200: { description: "Disponibilidad", content: { "application/json": { schema: esquemaDisponibilidad } } },
    404: { description: "Complejo no encontrado", content: { "application/json": { schema: esquemaErrorApi } } },
  },
});

export function registrarRutaPublico<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  app.openapi(rutaComplejoPublico, async (c) => {
    const empresa = await obtenerEmpresaActual(c.get("subdominio"), c.get("deps"));
    c.header("cache-control", CACHE_PUBLICA);
    return c.json(await obtenerVistaPublica(empresa, c.get("deps")), 200);
  });

  // La disponibilidad cambia en segundos: nunca se guarda en el navegador; se avisa en vivo.
  // `x-cache-redis` dice si salió de Redis (HIT) o de la base (MISS), y `server-timing` cuánto tardó el back.
  app.openapi(rutaDisponibilidad, async (c) => {
    const inicio = Date.now();
    const empresa = await obtenerEmpresaActual(c.get("subdominio"), c.get("deps"));
    let origen = "MISS";
    const disponibilidad = await consultarDisponibilidad(c.req.valid("query").fecha, empresa, c.get("deps"), new Date(), (de) => {
      origen = de === "cache" ? "HIT" : "MISS";
    });
    c.header("cache-control", "no-store");
    c.header("x-cache-redis", origen);
    c.header("server-timing", `back;dur=${Date.now() - inicio}`);
    return c.json(disponibilidad, 200);
  });
}
