import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { esquemaErrorApi, esquemaFicha, esquemaFichaGuardada, esquemaInicioChat, esquemaPedidoChat } from "@pichangaflow/shared";
import type { Context } from "hono";
import { getCookie } from "hono/cookie";
import { obtenerSesion, type SesionActual } from "../../../application/casos-de-uso/acceso/sesion";
import { borrarFicha, crearFicha, editarFicha, listarFichas } from "../../../application/casos-de-uso/chatbot/conocimiento";
import { iniciarChat, LimiteDelChatbot, responderPregunta, type Persona } from "../../../application/casos-de-uso/chatbot/preguntar";
import { obtenerEmpresaActual } from "../../../application/casos-de-uso/empresas/consultar-empresas";
import { quienPregunta, rolDelChat } from "../../../domain/chatbot/chatbot";
import type { Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { EntornoApp } from "../contexto";
import { COOKIE_SESION, exigirSesion } from "../middleware/peticion";

/** El middleware garantiza que el Admin de empresa siempre llega con su empresa. */
const empresaDe = (sesion: SesionActual) => sesion.empresa as Empresa;

/** Para el límite, la cuenta si ingresó en este complejo (si no, la huella de su conexión); y su rol, para responder según su panel. */
async function personaDe<Env extends object>(c: Context<EntornoApp<Env>>): Promise<Persona> {
  const deps = c.get("deps");
  const sesion = await obtenerSesion(getCookie(c, COOKIE_SESION), c.get("subdominio"), deps).catch(() => null);
  return { quien: quienPregunta(sesion?.usuario.id ?? null, await deps.tokens.huella(c.get("ip"))), rol: rolDelChat(sesion?.rol) };
}

const parametroId = z.object({ id: z.uuid() });
const cuerpoFicha = { content: { "application/json": { schema: esquemaFicha } } };
const fichaGuardada = { content: { "application/json": { schema: esquemaFichaGuardada } } };

const rutaInicio = createRoute({
  method: "get",
  path: "/api/chatbot/inicio",
  summary: "Saludo del chatbot: nombre, contacto, preguntas de ejemplo y mensajes que quedan hoy",
  responses: {
    200: { description: "Inicio del chat", content: { "application/json": { schema: esquemaInicioChat } } },
    404: { description: "Complejo no encontrado", content: { "application/json": { schema: esquemaErrorApi } } },
  },
});

const rutaFichas = createRoute({
  method: "get",
  path: "/api/conocimiento",
  summary: "Fichas de la base de conocimiento del chatbot",
  responses: { 200: { description: "Fichas", content: { "application/json": { schema: z.array(esquemaFichaGuardada) } } } },
});

const rutaCrearFicha = createRoute({
  method: "post",
  path: "/api/conocimiento",
  summary: "Agrega una ficha (máximo 30)",
  request: { body: cuerpoFicha },
  responses: { 201: { description: "Creada", ...fichaGuardada } },
});

const rutaEditarFicha = createRoute({
  method: "put",
  path: "/api/conocimiento/{id}",
  summary: "Cambia el título y el texto de una ficha",
  request: { params: parametroId, body: cuerpoFicha },
  responses: { 200: { description: "Guardada", ...fichaGuardada } },
});

const rutaBorrarFicha = createRoute({
  method: "delete",
  path: "/api/conocimiento/{id}",
  summary: "Borra una ficha",
  request: { params: parametroId },
  responses: { 204: { description: "Borrada" } },
});

export function registrarRutasChatbot<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  // Chatbot del complejo (RF-IA-01 a 04): cualquiera, con o sin cuenta.
  app.openapi(rutaInicio, async (c) => {
    const empresa = await obtenerEmpresaActual(c.get("subdominio"), c.get("deps"));
    c.header("cache-control", "no-store");
    return c.json(await iniciarChat(empresa, await personaDe(c), c.get("deps")), 200);
  });

  // La respuesta llega por partes (texto plano) mientras la IA escribe.
  app.post("/api/chatbot", async (c) => {
    const pedido = esquemaPedidoChat.safeParse(await c.req.json().catch(() => null));
    if (!pedido.success) throw new ErrorDeNegocio("datos_invalidos", pedido.error.issues[0]?.message ?? "Revisa tu pregunta.");

    const deps = c.get("deps");
    const empresa = await obtenerEmpresaActual(c.get("subdominio"), deps);
    try {
      const respuesta = await responderPregunta(pedido.data, empresa, await personaDe(c), deps);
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

  // Base de conocimiento (RF-CFG-12): solo el admin de la empresa.
  for (const ruta of ["/api/conocimiento", "/api/conocimiento/*"]) app.use(ruta, exigirSesion<Env>(["admin_empresa"]));

  app.openapi(rutaFichas, async (c) => c.json(await listarFichas(empresaDe(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaCrearFicha, async (c) => c.json(await crearFicha(c.req.valid("json"), empresaDe(c.get("sesion")), c.get("deps")), 201));

  app.openapi(rutaEditarFicha, async (c) => c.json(await editarFicha(c.req.valid("param").id, c.req.valid("json"), empresaDe(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaBorrarFicha, async (c) => {
    await borrarFicha(c.req.valid("param").id, empresaDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });
}
