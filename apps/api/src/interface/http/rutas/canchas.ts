import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { esquemaCancha, esquemaDatosCancha, esquemaEstadoCancha, esquemaFoto, esquemaListaCanchas, esquemaPlano } from "@pichangaflow/shared";
import { createMiddleware } from "hono/factory";
import { exigirRol, type SesionActual } from "../../../application/casos-de-uso/acceso/sesion";
import {
  agregarFotoCancha,
  cambiarEstadoCancha,
  crearCancha,
  editarCancha,
  guardarPlano,
  listarCanchas,
  quitarFotoCancha,
} from "../../../application/casos-de-uso/complejo/canchas";
import type { Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { EntornoApp } from "../contexto";
import { exigirSesion } from "../middleware/peticion";

/** El middleware garantiza que el personal siempre llega con su empresa. */
const contextoDe = (sesion: SesionActual) => ({ empresa: sesion.empresa as Empresa, usuario: sesion.usuario });

const parametroId = z.object({ id: z.uuid() });

const NO_ES_ID = "Esa cancha no existe.";

/** Todo el personal ve las canchas; solo el Admin de empresa las cambia (FR-017). */
function soloAdminParaCambiar<Env extends object>() {
  return createMiddleware<EntornoApp<Env>>(async (c, next) => {
    if (c.req.method !== "GET") exigirRol(c.get("sesion"), ["admin_empresa"]);
    await next();
  });
}

const rutaListar = createRoute({
  method: "get",
  path: "/api/canchas",
  summary: "Canchas del complejo y el máximo del plan",
  responses: { 200: { description: "Canchas", content: { "application/json": { schema: esquemaListaCanchas } } } },
});

const rutaCrear = createRoute({
  method: "post",
  path: "/api/canchas",
  summary: "Crea una cancha, dentro del límite del plan",
  request: { body: { content: { "application/json": { schema: esquemaDatosCancha } } } },
  responses: { 201: { description: "Cancha creada", content: { "application/json": { schema: esquemaCancha } } } },
});

// Va antes que `/api/canchas/{id}` para que "plano" no se lea como un id.
const rutaPlano = createRoute({
  method: "put",
  path: "/api/canchas/plano",
  summary: "Guarda la posición y el giro de cada cancha en el plano",
  request: { body: { content: { "application/json": { schema: esquemaPlano } } } },
  responses: { 204: { description: "Plano guardado" } },
});

const rutaEditar = createRoute({
  method: "put",
  path: "/api/canchas/{id}",
  summary: "Edita los datos de una cancha",
  request: { params: parametroId, body: { content: { "application/json": { schema: esquemaDatosCancha } } } },
  responses: { 204: { description: "Guardada" } },
});

const rutaEstado = createRoute({
  method: "post",
  path: "/api/canchas/{id}/estado",
  summary: "Activa, pone en mantenimiento o desactiva una cancha",
  request: { params: parametroId, body: { content: { "application/json": { schema: z.object({ estado: esquemaEstadoCancha }) } } } },
  responses: { 204: { description: "Estado cambiado" } },
});

const rutaQuitarFoto = createRoute({
  method: "delete",
  path: "/api/canchas/{id}/fotos/{foto}",
  summary: "Quita una foto de la cancha",
  request: { params: parametroId.extend({ foto: z.uuid() }) },
  responses: { 204: { description: "Quitada" } },
});

export function registrarRutasCanchas<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  for (const ruta of ["/api/canchas", "/api/canchas/*"]) {
    app.use(ruta, exigirSesion<Env>(["admin_empresa", "cajero", "garitero"]));
    app.use(ruta, soloAdminParaCambiar<Env>());
  }

  app.openapi(rutaListar, async (c) => c.json(await listarCanchas(c.get("sesion").empresa as Empresa, c.get("deps")), 200));

  app.openapi(rutaCrear, async (c) => c.json(await crearCancha(c.req.valid("json"), contextoDe(c.get("sesion")), c.get("deps")), 201));

  app.openapi(rutaPlano, async (c) => {
    await guardarPlano(c.req.valid("json").canchas, contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });

  app.openapi(rutaEditar, async (c) => {
    await editarCancha(c.req.valid("param").id, c.req.valid("json"), contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });

  app.openapi(rutaEstado, async (c) => {
    await cambiarEstadoCancha(c.req.valid("param").id, c.req.valid("json").estado, contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });

  // La foto llega como bytes en el cuerpo, ya reducida por el navegador.
  app.post("/api/canchas/:id/fotos", async (c) => {
    const parametro = parametroId.safeParse({ id: c.req.param("id") });
    if (!parametro.success) throw new ErrorDeNegocio("datos_invalidos", NO_ES_ID);

    const foto = await agregarFotoCancha(parametro.data.id,new Uint8Array(await c.req.arrayBuffer()), contextoDe(c.get("sesion")), c.get("deps"));
    return c.json(esquemaFoto.parse(foto), 201);
  });

  app.openapi(rutaQuitarFoto, async (c) => {
    const { id, foto } = c.req.valid("param");
    await quitarFotoCancha(id, foto, contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });
}
