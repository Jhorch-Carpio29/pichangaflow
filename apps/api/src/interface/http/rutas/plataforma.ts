import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import {
  esquemaFicha,
  esquemaFichaGuardada,
  esquemaFiltrosAuditoriaGlobal,
  esquemaInicioChat,
  esquemaNuevoPagoSuscripcion,
  esquemaPagoSuscripcion,
  esquemaPaginaAuditoriaGlobal,
  esquemaPanelGlobal,
  esquemaPedidoChat,
  esquemaSuscripcion,
} from "@pichangaflow/shared";
import { LimiteDelChatbot } from "../../../application/casos-de-uso/chatbot/preguntar";
import { borrarFichaGlobal, crearFichaGlobal, editarFichaGlobal, iniciarChatGlobal, listarFichasGlobales, responderGlobal } from "../../../application/casos-de-uso/plataforma/conocimiento-y-chat";
import { verAuditoriaGlobal, verPanelGlobal } from "../../../application/casos-de-uso/plataforma/panel";
import { listarSuscripciones, pagosDe, registrarPagoSuscripcion } from "../../../application/casos-de-uso/plataforma/planes-y-suscripciones";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { EntornoApp } from "../contexto";
import { exigirSesion, soloDireccionAdmin } from "../middleware/peticion";

const json = <Esquema extends z.ZodType>(schema: Esquema) => ({ content: { "application/json": { schema } } });
const parametroId = z.object({ id: z.uuid() });
const parametroEmpresa = z.object({ empresaId: z.uuid() });

const rutaPanel = createRoute({
  method: "get",
  path: "/api/plataforma/panel",
  summary: "Panel global: empresas, reservas, ventas y chatbot de hoy y del mes (RF-AG-06)",
  responses: { 200: { description: "Panel", ...json(esquemaPanelGlobal) } },
});

const rutaAuditoria = createRoute({
  method: "get",
  path: "/api/plataforma/auditoria",
  summary: "Auditoría global con filtros, 50 por página (RF-AG-07)",
  request: { query: esquemaFiltrosAuditoriaGlobal },
  responses: { 200: { description: "Registros", ...json(esquemaPaginaAuditoriaGlobal) } },
});

const rutaSuscripciones = createRoute({
  method: "get",
  path: "/api/plataforma/suscripciones",
  summary: "Vencimiento y estado de la suscripción de cada empresa (RF-AG-09)",
  responses: { 200: { description: "Suscripciones", ...json(z.array(esquemaSuscripcion)) } },
});

const rutaPagos = createRoute({
  method: "get",
  path: "/api/plataforma/suscripciones/{empresaId}/pagos",
  summary: "Pagos de suscripción de una empresa",
  request: { params: parametroEmpresa },
  responses: { 200: { description: "Pagos", ...json(z.array(esquemaPagoSuscripcion)) } },
});

const rutaRegistrarPago = createRoute({
  method: "post",
  path: "/api/plataforma/suscripciones/{empresaId}/pagos",
  summary: "Registra un pago de suscripción y corre el vencimiento",
  request: { params: parametroEmpresa, body: json(esquemaNuevoPagoSuscripcion) },
  responses: { 201: { description: "Pago registrado", ...json(esquemaPagoSuscripcion) } },
});

const rutaFichas = createRoute({
  method: "get",
  path: "/api/plataforma/conocimiento",
  summary: "Fichas de la base de conocimiento general (RF-AG-10)",
  responses: { 200: { description: "Fichas", ...json(z.array(esquemaFichaGuardada)) } },
});

const rutaCrearFicha = createRoute({
  method: "post",
  path: "/api/plataforma/conocimiento",
  summary: "Agrega una ficha general (máximo 30)",
  request: { body: json(esquemaFicha) },
  responses: { 201: { description: "Creada", ...json(esquemaFichaGuardada) } },
});

const rutaEditarFicha = createRoute({
  method: "put",
  path: "/api/plataforma/conocimiento/{id}",
  summary: "Cambia una ficha general",
  request: { params: parametroId, body: json(esquemaFicha) },
  responses: { 200: { description: "Guardada", ...json(esquemaFichaGuardada) } },
});

const rutaBorrarFicha = createRoute({
  method: "delete",
  path: "/api/plataforma/conocimiento/{id}",
  summary: "Borra una ficha general",
  request: { params: parametroId },
  responses: { 204: { description: "Borrada" } },
});

const rutaInicioChat = createRoute({
  method: "get",
  path: "/api/plataforma/chatbot/inicio",
  summary: "Saludo del robot del panel global",
  responses: { 200: { description: "Inicio del chat", ...json(esquemaInicioChat) } },
});

/** Todo es del Admin Global y solo en la dirección del panel global (FR-011). */
export function registrarRutasPlataforma<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  app.use("/api/plataforma/*", soloDireccionAdmin<Env>(), exigirSesion<Env>(["admin_global"]));

  const actor = (c: { get(clave: "sesion"): { usuario: { id: string } }; get(clave: "ip"): string }) => ({ usuarioId: c.get("sesion").usuario.id, ip: c.get("ip") });

  app.openapi(rutaPanel, async (c) => {
    c.header("cache-control", "no-store");
    return c.json(await verPanelGlobal(c.get("deps")), 200);
  });

  app.openapi(rutaAuditoria, async (c) => c.json(await verAuditoriaGlobal(c.req.valid("query"), c.get("deps")), 200));

  app.openapi(rutaSuscripciones, async (c) => c.json(await listarSuscripciones(c.get("deps")), 200));

  app.openapi(rutaPagos, async (c) => c.json(await pagosDe(c.req.valid("param").empresaId, c.get("deps")), 200));

  app.openapi(rutaRegistrarPago, async (c) => c.json(await registrarPagoSuscripcion(c.req.valid("param").empresaId, c.req.valid("json"), actor(c), c.get("deps")), 201));

  app.openapi(rutaFichas, async (c) => c.json(await listarFichasGlobales(c.get("deps")), 200));

  app.openapi(rutaCrearFicha, async (c) => c.json(await crearFichaGlobal(c.req.valid("json"), actor(c), c.get("deps")), 201));

  app.openapi(rutaEditarFicha, async (c) => c.json(await editarFichaGlobal(c.req.valid("param").id, c.req.valid("json"), actor(c), c.get("deps")), 200));

  app.openapi(rutaBorrarFicha, async (c) => {
    await borrarFichaGlobal(c.req.valid("param").id, actor(c), c.get("deps"));
    return c.body(null, 204);
  });

  app.openapi(rutaInicioChat, async (c) => {
    c.header("cache-control", "no-store");
    return c.json(await iniciarChatGlobal(c.get("sesion").usuario.id, c.get("deps")), 200);
  });

  // La respuesta llega por partes (texto plano) mientras la IA escribe.
  app.post("/api/plataforma/chatbot", async (c) => {
    const pedido = esquemaPedidoChat.safeParse(await c.req.json().catch(() => null));
    if (!pedido.success) throw new ErrorDeNegocio("datos_invalidos", pedido.error.issues[0]?.message ?? "Revisa tu pregunta.");

    try {
      const respuesta = await responderGlobal(pedido.data, c.get("sesion").usuario.id, c.get("deps"));
      return c.body(respuesta.pipeThrough(new TextEncoderStream()), 200, {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      });
    } catch (error) {
      if (error instanceof LimiteDelChatbot) return c.json({ codigo: error.codigo, mensaje: error.message, whatsapp: error.whatsapp }, 429);
      throw error;
    }
  });
}
