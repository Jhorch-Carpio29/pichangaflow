import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { esquemaCopiarTarifas, esquemaDiaTurnos, esquemaHorario, esquemaTarifasCancha } from "@pichangaflow/shared";
import type { SesionActual } from "../../../application/casos-de-uso/acceso/sesion";
import {
  consultarTurnos,
  copiarTarifas,
  guardarHorario,
  guardarTarifas,
  obtenerHorario,
  obtenerTarifas,
} from "../../../application/casos-de-uso/complejo/horario";
import type { Empresa } from "../../../domain/empresa/empresa";
import type { EntornoApp } from "../contexto";
import { exigirSesion, PERSONAL, soloAdminParaCambiar } from "../middleware/peticion";

/** El middleware garantiza que el personal siempre llega con su empresa. */
const empresaDe = (sesion: SesionActual) => sesion.empresa as Empresa;
const contextoDe = (sesion: SesionActual) => ({ empresa: empresaDe(sesion), usuario: sesion.usuario });

const parametroId = z.object({ id: z.uuid() });

const rutaHorario = createRoute({
  method: "get",
  path: "/api/horario",
  summary: "Horario de operación por día y duración del turno",
  responses: { 200: { description: "Horario", content: { "application/json": { schema: esquemaHorario } } } },
});

const rutaGuardarHorario = createRoute({
  method: "put",
  path: "/api/horario",
  summary: "Guarda el horario de operación",
  request: { body: { content: { "application/json": { schema: esquemaHorario } } } },
  responses: { 204: { description: "Guardado" } },
});

const rutaTarifas = createRoute({
  method: "get",
  path: "/api/canchas/{id}/tarifas",
  summary: "Franjas de precio y precio de feriado de una cancha",
  request: { params: parametroId },
  responses: { 200: { description: "Tarifas", content: { "application/json": { schema: esquemaTarifasCancha } } } },
});

const rutaGuardarTarifas = createRoute({
  method: "put",
  path: "/api/canchas/{id}/tarifas",
  summary: "Reemplaza las franjas de precio de una cancha",
  request: { params: parametroId, body: { content: { "application/json": { schema: esquemaTarifasCancha } } } },
  responses: { 204: { description: "Guardadas" } },
});

const rutaCopiarTarifas = createRoute({
  method: "post",
  path: "/api/canchas/{id}/tarifas/copiar",
  summary: "Copia las tarifas de una cancha a otras",
  request: { params: parametroId, body: { content: { "application/json": { schema: esquemaCopiarTarifas } } } },
  responses: { 204: { description: "Copiadas" } },
});

const rutaTurnos = createRoute({
  method: "get",
  path: "/api/turnos",
  summary: "Turnos de un día con su precio y su estado",
  request: { query: z.object({ fecha: z.iso.date("Indica la fecha como AAAA-MM-DD."), cancha: z.uuid().optional() }) },
  responses: { 200: { description: "Turnos del día", content: { "application/json": { schema: esquemaDiaTurnos } } } },
});

export function registrarRutasHorario<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  // Las rutas de tarifas viven bajo /api/canchas/*, que ya tiene su middleware.
  for (const ruta of ["/api/horario", "/api/turnos"]) {
    app.use(ruta, exigirSesion<Env>(PERSONAL));
    app.use(ruta, soloAdminParaCambiar<Env>());
  }

  app.openapi(rutaHorario, async (c) => c.json(await obtenerHorario(empresaDe(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaGuardarHorario, async (c) => {
    await guardarHorario(c.req.valid("json"), contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });

  app.openapi(rutaTarifas, async (c) => c.json(await obtenerTarifas(c.req.valid("param").id, empresaDe(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaGuardarTarifas, async (c) => {
    await guardarTarifas(c.req.valid("param").id, c.req.valid("json"), contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });

  app.openapi(rutaCopiarTarifas, async (c) => {
    await copiarTarifas(c.req.valid("param").id, c.req.valid("json").destinos, contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });

  app.openapi(rutaTurnos, async (c) => {
    const { fecha, cancha } = c.req.valid("query");
    return c.json(await consultarTurnos(fecha, cancha, empresaDe(c.get("sesion")), c.get("deps")), 200);
  });
}
