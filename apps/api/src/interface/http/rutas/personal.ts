import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { esquemaInvitarPersonal, esquemaPersona } from "@pichangaflow/shared";
import type { SesionActual } from "../../../application/casos-de-uso/acceso/sesion";
import {
  desactivarPersonal,
  invitarPersonal,
  listarPersonal,
  reactivarPersonal,
  reenviarInvitacion,
} from "../../../application/casos-de-uso/personal/gestionar-personal";
import type { Empresa } from "../../../domain/empresa/empresa";
import type { EntornoApp } from "../contexto";
import { exigirSesion } from "../middleware/peticion";

const parametroId = z.object({ id: z.uuid() });

/** El middleware garantiza que el Admin de empresa siempre llega con su empresa. */
const empresaDe = (sesion: SesionActual) => sesion.empresa as Empresa;

const rutaListar = createRoute({
  method: "get",
  path: "/api/personal",
  summary: "Lista el personal del complejo",
  responses: { 200: { description: "Personal", content: { "application/json": { schema: z.array(esquemaPersona) } } } },
});

const rutaInvitar = createRoute({
  method: "post",
  path: "/api/personal",
  summary: "Registra a un cajero o garitero y le envía su invitación",
  request: { body: { content: { "application/json": { schema: esquemaInvitarPersonal } } } },
  responses: { 201: { description: "Invitación enviada" } },
});

const rutaAccion = (accion: string, summary: string) =>
  createRoute({ method: "post", path: `/api/personal/{id}/${accion}`, summary, request: { params: parametroId }, responses: { 204: { description: "Listo" } } });

export function registrarRutasPersonal<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  for (const ruta of ["/api/personal", "/api/personal/*"]) app.use(ruta, exigirSesion<Env>(["admin_empresa"]));

  app.openapi(rutaListar, async (c) => c.json(await listarPersonal(empresaDe(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaInvitar, async (c) => {
    await invitarPersonal(c.req.valid("json"), empresaDe(c.get("sesion")), c.get("direccionDe"), c.get("deps"));
    return c.body(null, 201);
  });

  app.openapi(rutaAccion("desactivar", "Desactiva a una persona y cierra sus sesiones"), async (c) => {
    const sesion = c.get("sesion");
    await desactivarPersonal(c.req.valid("param").id, empresaDe(sesion), sesion.usuario, c.get("deps"));
    return c.body(null, 204);
  });

  app.openapi(rutaAccion("reactivar", "Reactiva a una persona"), async (c) => {
    await reactivarPersonal(c.req.valid("param").id, empresaDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });

  app.openapi(rutaAccion("reenviar", "Reenvía la invitación"), async (c) => {
    await reenviarInvitacion(c.req.valid("param").id, empresaDe(c.get("sesion")), c.get("direccionDe"), c.get("deps"));
    return c.body(null, 204);
  });
}
