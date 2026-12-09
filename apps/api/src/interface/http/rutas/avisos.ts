import { createRoute, type OpenAPIHono } from "@hono/zod-openapi";
import { esquemaFiltrosAvisos, esquemaPaginaAvisos, esquemaSinLeer } from "@pichangaflow/shared";
import { z } from "zod";
import { contarSinLeer, listarAvisos, marcarLeido, marcarTodo, type ContextoAvisos } from "../../../application/casos-de-uso/avisos/avisos";
import type { SesionActual } from "../../../application/casos-de-uso/acceso/sesion";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { EntornoApp } from "../contexto";
import { exigirSesion } from "../middleware/peticion";

const json = <Esquema extends z.ZodType>(descripcion: string, schema: Esquema) => ({ description: descripcion, content: { "application/json": { schema } } });

/** La campana es de los roles de un complejo; el Admin Global no la tiene en esta versión. */
function contextoDe(sesion: SesionActual): ContextoAvisos {
  if (!sesion.empresa || sesion.rol === "admin_global") throw new ErrorDeNegocio("sin_permiso", "Los avisos se ven en la página de un complejo.");
  return { empresa: sesion.empresa, usuario: sesion.usuario, rol: sesion.rol };
}

const rutaListar = createRoute({
  method: "get",
  path: "/api/avisos",
  summary: "Avisos de la campana, del más nuevo al más viejo",
  request: { query: esquemaFiltrosAvisos },
  responses: { 200: json("Avisos", esquemaPaginaAvisos) },
});
const rutaSinLeer = createRoute({ method: "get", path: "/api/avisos/sin-leer", summary: "Cuántos avisos faltan leer", responses: { 200: json("Contador", esquemaSinLeer) } });
const rutaLeido = createRoute({
  method: "post",
  path: "/api/avisos/{id}/leido",
  summary: "Marca un aviso como leído",
  request: { params: z.object({ id: z.coerce.number().int().positive() }) },
  responses: { 204: { description: "Leído" } },
});
const rutaTodo = createRoute({ method: "post", path: "/api/avisos/leidos", summary: "Marca todos como leídos", responses: { 204: { description: "Leídos" } } });

/** Campana de cada rol del complejo (RF-NOT-03). */
export function registrarRutasAvisos<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  for (const ruta of ["/api/avisos", "/api/avisos/*"]) {
    app.use(ruta, exigirSesion<Env>());
    app.use(ruta, async (c, siguiente) => {
      await siguiente();
      c.header("cache-control", "no-store");
    });
  }

  app.openapi(rutaListar, async (c) => c.json(await listarAvisos(c.req.valid("query"), contextoDe(c.get("sesion")), c.get("deps")), 200));
  app.openapi(rutaSinLeer, async (c) => c.json(await contarSinLeer(contextoDe(c.get("sesion")), c.get("deps")), 200));
  app.openapi(rutaLeido, async (c) => {
    await marcarLeido(c.req.valid("param").id, contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });
  app.openapi(rutaTodo, async (c) => {
    await marcarTodo(contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });
}
