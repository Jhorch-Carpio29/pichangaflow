import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { esquemaCrearEmpresa, esquemaDatosPlan, esquemaEditarEmpresa, esquemaEmpresa, esquemaInvitarAdmin, esquemaPlan } from "@pichangaflow/shared";
import { crearEmpresa, reintentarAlta } from "../../../application/casos-de-uso/empresas/alta-empresa";
import { obtenerEmpresa } from "../../../application/casos-de-uso/empresas/consultar-empresas";
import { editarEmpresa, reactivarEmpresa, suspenderEmpresa } from "../../../application/casos-de-uso/empresas/gestionar-empresa";
import { crearPlan, editarPlan } from "../../../application/casos-de-uso/plataforma/planes-y-suscripciones";
import { invitarAdminEmpresa } from "../../../application/casos-de-uso/personal/gestionar-personal";
import type { Empresa } from "../../../domain/empresa/empresa";
import type { EntornoApp } from "../contexto";
import { exigirSesion, soloDireccionAdmin } from "../middleware/peticion";

const empresaJson = { "application/json": { schema: esquemaEmpresa } };
const parametroId = z.object({ id: z.uuid() });

/** Quita lo interno de la empresa antes de enviarla. */
function presentar({ id, nombre, ruc, subdominio, estado, planId, plan, colorMarca, creadoEn }: Empresa) {
  return { id, nombre, ruc, subdominio, estado, planId, plan, colorMarca, creadoEn: creadoEn.toISOString() };
}

const rutaListar = createRoute({
  method: "get",
  path: "/api/empresas",
  summary: "Lista y busca empresas",
  request: { query: z.object({ buscar: z.string().max(80).optional() }) },
  responses: { 200: { description: "Empresas", content: { "application/json": { schema: z.array(esquemaEmpresa) } } } },
});

const rutaPlanes = createRoute({
  method: "get",
  path: "/api/planes",
  summary: "Lista los planes",
  responses: { 200: { description: "Planes", content: { "application/json": { schema: z.array(esquemaPlan) } } } },
});

const rutaCrear = createRoute({
  method: "post",
  path: "/api/empresas",
  summary: "Crea una empresa y prepara su base",
  request: { body: { content: { "application/json": { schema: esquemaCrearEmpresa } } } },
  responses: { 201: { description: "Empresa creada", content: empresaJson } },
});

const rutaObtener = createRoute({
  method: "get",
  path: "/api/empresas/{id}",
  summary: "Devuelve una empresa",
  request: { params: parametroId },
  responses: { 200: { description: "Empresa", content: empresaJson } },
});

const rutaEditar = createRoute({
  method: "patch",
  path: "/api/empresas/{id}",
  summary: "Edita una empresa",
  request: { params: parametroId, body: { content: { "application/json": { schema: esquemaEditarEmpresa } } } },
  responses: { 200: { description: "Empresa actualizada", content: empresaJson } },
});

const rutaAccion = (accion: string, summary: string) =>
  createRoute({
    method: "post",
    path: `/api/empresas/{id}/${accion}`,
    summary,
    request: { params: parametroId },
    responses: { 200: { description: "Empresa actualizada", content: empresaJson } },
  });

const rutaCrearPlan = createRoute({
  method: "post",
  path: "/api/planes",
  summary: "Crea un plan con precio y límites (RF-AG-08)",
  request: { body: { content: { "application/json": { schema: esquemaDatosPlan } } } },
  responses: { 201: { description: "Plan creado", content: { "application/json": { schema: esquemaPlan } } } },
});

const rutaEditarPlan = createRoute({
  method: "put",
  path: "/api/planes/{id}",
  summary: "Cambia el precio y los límites de un plan",
  request: { params: parametroId, body: { content: { "application/json": { schema: esquemaDatosPlan } } } },
  responses: { 200: { description: "Plan actualizado", content: { "application/json": { schema: esquemaPlan } } } },
});

const rutaInvitarAdmin = createRoute({
  method: "post",
  path: "/api/empresas/{id}/invitar-admin",
  summary: "Invita o reinvita al Admin de empresa",
  request: { params: parametroId, body: { content: { "application/json": { schema: esquemaInvitarAdmin } } } },
  responses: { 204: { description: "Invitación enviada" } },
});

export function registrarRutasEmpresas<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  for (const ruta of ["/api/empresas", "/api/empresas/*", "/api/planes", "/api/planes/*"]) {
    app.use(ruta, soloDireccionAdmin<Env>(), exigirSesion<Env>(["admin_global"]));
  }

  const actor = (c: { get(clave: "sesion"): { usuario: { id: string } }; get(clave: "ip"): string }) => ({ usuarioId: c.get("sesion").usuario.id, ip: c.get("ip") });

  app.openapi(rutaListar, async (c) => {
    const empresas = await c.get("deps").empresas.listar(c.req.valid("query").buscar);
    return c.json(empresas.map(presentar), 200);
  });

  app.openapi(rutaPlanes, async (c) => c.json(await c.get("deps").planes.listar(), 200));

  app.openapi(rutaCrearPlan, async (c) => c.json(await crearPlan(c.req.valid("json"), actor(c), c.get("deps")), 201));

  app.openapi(rutaEditarPlan, async (c) => c.json(await editarPlan(c.req.valid("param").id, c.req.valid("json"), actor(c), c.get("deps")), 200));

  app.openapi(rutaCrear, async (c) => {
    const empresa = await crearEmpresa(c.req.valid("json"), actor(c), c.get("deps"));
    return c.json(presentar(empresa), 201);
  });

  app.openapi(rutaObtener, async (c) => {
    const empresa = await obtenerEmpresa(c.req.valid("param").id, c.get("deps"));
    return c.json(presentar(empresa), 200);
  });

  app.openapi(rutaEditar, async (c) => {
    const empresa = await editarEmpresa(c.req.valid("param").id, c.req.valid("json"), actor(c), c.get("deps"));
    return c.json(presentar(empresa), 200);
  });

  app.openapi(rutaAccion("reintentar", "Reintenta un alta con error"), async (c) => {
    const empresa = await reintentarAlta(c.req.valid("param").id, actor(c), c.get("deps"));
    return c.json(presentar(empresa), 200);
  });

  app.openapi(rutaAccion("suspender", "Suspende una empresa"), async (c) => {
    const empresa = await suspenderEmpresa(c.req.valid("param").id, actor(c), c.get("deps"));
    return c.json(presentar(empresa), 200);
  });

  app.openapi(rutaInvitarAdmin, async (c) => {
    await invitarAdminEmpresa(c.req.valid("param").id, c.req.valid("json"), actor(c), c.get("direccionDe"), c.get("deps"));
    return c.body(null, 204);
  });

  app.openapi(rutaAccion("reactivar", "Reactiva una empresa"), async (c) => {
    const empresa = await reactivarEmpresa(c.req.valid("param").id, actor(c), c.get("deps"));
    return c.json(presentar(empresa), 200);
  });
}
