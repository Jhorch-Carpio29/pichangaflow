import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { esquemaAforo, esquemaAnulacionEntrada, esquemaEntrada, esquemaEntradas, esquemaNuevasEntradas } from "@pichangaflow/shared";
import { anularEntrada, generarEntradas, listarEntradas, verAforo } from "../../../application/casos-de-uso/eventos/entradas";
import type { EntornoApp } from "../contexto";
import { exigirSesion } from "../middleware/peticion";
import { contextoDe } from "./reservas";

const json = <Esquema extends z.ZodType>(descripcion: string, schema: Esquema) => ({ description: descripcion, content: { "application/json": { schema } } });
const cuerpo = <Esquema extends z.ZodType>(schema: Esquema) => ({ body: { content: { "application/json": { schema } } } });
const parametroId = z.object({ id: z.uuid() });

const rutaGenerar = createRoute({
  method: "post",
  path: "/api/eventos/{id}/entradas",
  summary: "Genera entradas por tipo en un concierto confirmado, sin pasar el aforo",
  request: { params: parametroId, ...cuerpo(esquemaNuevasEntradas) },
  responses: { 201: json("Aforo al día", esquemaAforo) },
});

const rutaListar = createRoute({
  method: "get",
  path: "/api/eventos/{id}/entradas",
  summary: "Las entradas del concierto con código, tipo y estado, para descargarlas",
  request: { params: parametroId },
  responses: { 200: json("Entradas", esquemaEntradas) },
});

const rutaAnular = createRoute({
  method: "post",
  path: "/api/entradas/{id}/anular",
  summary: "Anula una entrada perdida o duplicada: desde ahora se rechaza en la puerta",
  request: { params: parametroId, ...cuerpo(esquemaAnulacionEntrada) },
  responses: { 200: json("Entrada anulada", esquemaEntrada) },
});

const rutaAforo = createRoute({
  method: "get",
  path: "/api/eventos/{id}/aforo",
  summary: "Generadas, usadas, anuladas y disponibles por tipo",
  request: { params: parametroId },
  responses: { 200: json("Aforo", esquemaAforo) },
});

export function registrarRutasEntradas<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  app.use("/api/entradas/*", exigirSesion<Env>());

  app.openapi(rutaGenerar, async (c) => c.json(await generarEntradas(c.req.valid("param").id, c.req.valid("json"), contextoDe(c.get("sesion")), c.get("deps")), 201));

  app.openapi(rutaListar, async (c) => c.json(await listarEntradas(c.req.valid("param").id, contextoDe(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaAnular, async (c) => c.json(await anularEntrada(c.req.valid("param").id, c.req.valid("json"), contextoDe(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaAforo, async (c) => c.json(await verAforo(c.req.valid("param").id, contextoDe(c.get("sesion")), c.get("deps")), 200));
}
