import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { esquemaBloqueo, esquemaCalendario, esquemaCambioFeriado, esquemaCierre, esquemaNuevoBloqueo } from "@pichangaflow/shared";
import type { SesionActual } from "../../../application/casos-de-uso/acceso/sesion";
import {
  agregarCierre,
  cambiarFeriado,
  crearBloqueo,
  listarBloqueos,
  obtenerCalendario,
  quitarBloqueo,
  quitarCierre,
} from "../../../application/casos-de-uso/complejo/calendario";
import type { Empresa } from "../../../domain/empresa/empresa";
import type { EntornoApp } from "../contexto";
import { exigirSesion, PERSONAL, soloAdminParaCambiar } from "../middleware/peticion";

/** El middleware garantiza que el personal siempre llega con su empresa. */
const empresaDe = (sesion: SesionActual) => sesion.empresa as Empresa;
const contextoDe = (sesion: SesionActual) => ({ empresa: empresaDe(sesion), usuario: sesion.usuario });

const parametroFecha = z.object({ fecha: z.iso.date("Indica la fecha como AAAA-MM-DD.") });

const rutaCalendario = createRoute({
  method: "get",
  path: "/api/calendario",
  summary: "Feriados del año (si abren o cierran) y cierres propios",
  request: { query: z.object({ anio: z.coerce.number().int().min(2020).max(2100) }) },
  responses: { 200: { description: "Calendario", content: { "application/json": { schema: esquemaCalendario } } } },
});

const rutaFeriado = createRoute({
  method: "put",
  path: "/api/feriados/{fecha}",
  summary: "Abre o cierra el complejo en un feriado nacional",
  request: { params: parametroFecha, body: { content: { "application/json": { schema: esquemaCambioFeriado } } } },
  responses: { 204: { description: "Guardado" } },
});

const rutaAgregarCierre = createRoute({
  method: "post",
  path: "/api/cierres",
  summary: "Cierra el complejo un día por un motivo propio",
  request: { body: { content: { "application/json": { schema: esquemaCierre } } } },
  responses: { 201: { description: "Cierre agregado" } },
});

const rutaQuitarCierre = createRoute({
  method: "delete",
  path: "/api/cierres/{fecha}",
  summary: "Quita un cierre propio",
  request: { params: parametroFecha },
  responses: { 204: { description: "Quitado" } },
});

const rutaBloqueos = createRoute({
  method: "get",
  path: "/api/bloqueos",
  summary: "Bloqueos que tocan el rango indicado",
  request: { query: z.object({ desde: z.iso.datetime({ offset: true }), hasta: z.iso.datetime({ offset: true }) }) },
  responses: { 200: { description: "Bloqueos", content: { "application/json": { schema: z.array(esquemaBloqueo) } } } },
});

const rutaCrearBloqueo = createRoute({
  method: "post",
  path: "/api/bloqueos",
  summary: "Bloquea un horario de una cancha o de todo el complejo",
  request: { body: { content: { "application/json": { schema: esquemaNuevoBloqueo } } } },
  responses: { 201: { description: "Bloqueo creado", content: { "application/json": { schema: esquemaBloqueo } } } },
});

const rutaQuitarBloqueo = createRoute({
  method: "delete",
  path: "/api/bloqueos/{id}",
  summary: "Quita un bloqueo",
  request: { params: z.object({ id: z.uuid() }) },
  responses: { 204: { description: "Quitado" } },
});

export function registrarRutasCalendario<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  for (const ruta of ["/api/calendario", "/api/feriados/*", "/api/cierres", "/api/cierres/*", "/api/bloqueos", "/api/bloqueos/*"]) {
    app.use(ruta, exigirSesion<Env>(PERSONAL));
    app.use(ruta, soloAdminParaCambiar<Env>());
  }

  app.openapi(rutaCalendario, async (c) => c.json(await obtenerCalendario(c.req.valid("query").anio, empresaDe(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaFeriado, async (c) => {
    await cambiarFeriado(c.req.valid("param").fecha, c.req.valid("json").abre, contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });

  app.openapi(rutaAgregarCierre, async (c) => {
    const { fecha, motivo } = c.req.valid("json");
    await agregarCierre(fecha, motivo, contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 201);
  });

  app.openapi(rutaQuitarCierre, async (c) => {
    await quitarCierre(c.req.valid("param").fecha, contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });

  app.openapi(rutaBloqueos, async (c) => {
    const { desde, hasta } = c.req.valid("query");
    return c.json(await listarBloqueos(new Date(desde), new Date(hasta), empresaDe(c.get("sesion")), c.get("deps")), 200);
  });

  app.openapi(rutaCrearBloqueo, async (c) => c.json(await crearBloqueo(c.req.valid("json"), contextoDe(c.get("sesion")), c.get("deps")), 201));

  app.openapi(rutaQuitarBloqueo, async (c) => {
    await quitarBloqueo(c.req.valid("param").id, contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });
}
