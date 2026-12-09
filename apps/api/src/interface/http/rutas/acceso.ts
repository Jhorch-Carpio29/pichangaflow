import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { esquemaEnlace, esquemaIngreso, esquemaRecuperar, esquemaRegistro, esquemaUsarEnlace, esquemaUsuarioSesion, SUBDOMINIO_ADMIN } from "@pichangaflow/shared";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { recuperarClave, registrarCliente } from "../../../application/casos-de-uso/acceso/cuentas";
import { consultarEnlace, usarEnlace } from "../../../application/casos-de-uso/acceso/enlaces";
import { iniciarSesion } from "../../../application/casos-de-uso/acceso/iniciar-sesion";
import { cerrarSesion, cerrarTodasLasSesiones } from "../../../application/casos-de-uso/acceso/sesion";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { EntornoApp } from "../contexto";
import { COOKIE_SESION, exigirSesion, exigirVerificacionHumana } from "../middleware/peticion";

const json = <T extends z.ZodType>(schema: T) => ({ "application/json": { schema } });
const cuerpo = <T extends z.ZodType>(schema: T) => ({ body: { content: json(schema) } });

const rutaIngresar = createRoute({
  method: "post",
  path: "/api/acceso/ingresar",
  summary: "Inicia sesión en la dirección actual",
  request: cuerpo(esquemaIngreso),
  responses: { 200: { description: "Sesión iniciada", content: json(esquemaUsuarioSesion) } },
});

const rutaSesion = createRoute({
  method: "get",
  path: "/api/acceso/sesion",
  summary: "Devuelve el usuario y su rol en esta dirección",
  responses: { 200: { description: "Sesión vigente", content: json(esquemaUsuarioSesion) } },
});

const rutaSalir = createRoute({ method: "post", path: "/api/acceso/salir", summary: "Cierra la sesión actual", responses: { 204: { description: "Sesión cerrada" } } });

const rutaSalirDeTodo = createRoute({
  method: "post",
  path: "/api/acceso/salir-de-todo",
  summary: "Cierra todas las sesiones del usuario",
  responses: { 204: { description: "Sesiones cerradas" } },
});

const rutaRecuperar = createRoute({
  method: "post",
  path: "/api/acceso/recuperar",
  summary: "Envía un enlace para cambiar la contraseña",
  request: cuerpo(esquemaRecuperar),
  responses: { 202: { description: "Pedido recibido, exista o no la cuenta" } },
});

const rutaVerEnlace = createRoute({
  method: "get",
  path: "/api/acceso/enlace",
  summary: "Dice qué pide un enlace de un solo uso",
  request: { query: z.object({ token: z.string().min(1).max(200) }) },
  responses: { 200: { description: "Enlace vigente", content: json(esquemaEnlace) } },
});

const rutaUsarEnlace = createRoute({
  method: "post",
  path: "/api/acceso/enlace",
  summary: "Usa un enlace: acepta la invitación, confirma el correo o cambia la contraseña",
  request: cuerpo(esquemaUsarEnlace),
  responses: { 200: { description: "Enlace usado", content: json(z.object({ tipo: esquemaEnlace.shape.tipo })) } },
});

const rutaRegistrar = createRoute({
  method: "post",
  path: "/api/cuentas",
  summary: "Registra a un cliente desde la página de un complejo",
  request: cuerpo(esquemaRegistro),
  responses: { 202: { description: "Pedido recibido, exista o no la cuenta" } },
});

export function registrarRutasAcceso<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  for (const ruta of ["/api/acceso/sesion", "/api/acceso/salir-de-todo"]) app.use(ruta, exigirSesion<Env>());
  for (const ruta of ["/api/acceso/ingresar", "/api/acceso/recuperar", "/api/cuentas"]) app.use(ruta, exigirVerificacionHumana<Env>());

  app.openapi(rutaIngresar, async (c) => {
    const { correo, clave } = c.req.valid("json");
    const { token, venceEn, usuario } = await iniciarSesion({ correo, clave, ip: c.get("ip"), subdominio: c.get("subdominio") }, c.get("deps"));

    setCookie(c, COOKIE_SESION, token, { httpOnly: true, secure: c.get("cookieSegura"), sameSite: "Lax", path: "/", expires: venceEn });

    return c.json(usuario, 200);
  });

  app.openapi(rutaSesion, (c) => {
    const { usuario, rol } = c.get("sesion");
    return c.json({ id: usuario.id, nombre: usuario.nombre, correo: usuario.correo, rol, correoConfirmado: usuario.correoConfirmado }, 200);
  });

  app.openapi(rutaSalir, async (c) => {
    await cerrarSesion(getCookie(c, COOKIE_SESION), c.get("deps"));
    deleteCookie(c, COOKIE_SESION, { path: "/" });
    return c.body(null, 204);
  });

  app.openapi(rutaSalirDeTodo, async (c) => {
    await cerrarTodasLasSesiones(c.get("sesion").usuario.id, c.get("deps"));
    deleteCookie(c, COOKIE_SESION, { path: "/" });
    return c.body(null, 204);
  });

  app.openapi(rutaRecuperar, async (c) => {
    const subdominio = c.get("subdominio");
    if (!subdominio) throw new ErrorDeNegocio("no_autenticado", "Recupera tu contraseña desde la página de tu complejo.");

    await recuperarClave(c.req.valid("json").correo, c.get("direccionDe")(subdominio), c.get("deps"));
    return c.body(null, 202);
  });

  app.openapi(rutaVerEnlace, async (c) => c.json(await consultarEnlace(c.req.valid("query").token, c.get("deps")), 200));

  app.openapi(rutaUsarEnlace, async (c) => c.json({ tipo: await usarEnlace(c.req.valid("json"), c.get("deps")) }, 200));

  app.openapi(rutaRegistrar, async (c) => {
    if (c.get("subdominio") === SUBDOMINIO_ADMIN) throw new ErrorDeNegocio("no_autenticado", "Crea tu cuenta desde la página de un complejo.");

    await registrarCliente(c.req.valid("json"), c.get("subdominio"), c.get("direccionDe"), c.get("deps"));
    return c.body(null, 202);
  });
}
