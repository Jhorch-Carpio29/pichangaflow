import { createRoute, type OpenAPIHono } from "@hono/zod-openapi";
import { esquemaComplejoPublico, esquemaErrorApi } from "@pichangaflow/shared";
import { obtenerEmpresaActual } from "../../../application/casos-de-uso/empresas/consultar-empresas";
import { obtenerVistaPublica } from "../../../application/casos-de-uso/complejo/publico";
import type { EntornoApp } from "../contexto";

/** Un minuto en el navegador: lo mismo que tarda KV en propagar un cambio del admin. */
const CACHE_PUBLICA = "public, max-age=60";

const rutaComplejoPublico = createRoute({
  method: "get",
  path: "/api/publico/complejo",
  summary: "Perfil, fotos, horario y canchas del complejo, sin cuenta",
  responses: {
    200: { description: "Vista pública", content: { "application/json": { schema: esquemaComplejoPublico } } },
    404: { description: "Complejo no encontrado", content: { "application/json": { schema: esquemaErrorApi } } },
  },
});

export function registrarRutaPublico<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  app.openapi(rutaComplejoPublico, async (c) => {
    const empresa = await obtenerEmpresaActual(c.get("subdominio"), c.get("deps"));
    c.header("cache-control", CACHE_PUBLICA);
    return c.json(await obtenerVistaPublica(empresa, c.get("deps")), 200);
  });
}
