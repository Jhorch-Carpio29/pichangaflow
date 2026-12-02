import { createRoute, type OpenAPIHono } from "@hono/zod-openapi";
import { esquemaIngreso, esquemaUsuarioSesion } from "@pichangaflow/shared";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { iniciarSesion } from "../../../application/casos-de-uso/acceso/iniciar-sesion";
import { cerrarSesion } from "../../../application/casos-de-uso/acceso/sesion";
import type { EntornoApp } from "../contexto";
import { COOKIE_SESION, exigirSesionAdmin, soloDireccionAdmin } from "../middleware/peticion";

const usuarioJson = { "application/json": { schema: esquemaUsuarioSesion } };

const rutaIngresar = createRoute({
  method: "post",
  path: "/api/acceso/ingresar",
  summary: "Inicia la sesión del Admin Global",
  request: { body: { content: { "application/json": { schema: esquemaIngreso } } } },
  responses: { 200: { description: "Sesión iniciada", content: usuarioJson } },
});

const rutaSalir = createRoute({
  method: "post",
  path: "/api/acceso/salir",
  summary: "Cierra la sesión",
  responses: { 204: { description: "Sesión cerrada" } },
});

const rutaSesion = createRoute({
  method: "get",
  path: "/api/acceso/sesion",
  summary: "Devuelve el usuario de la sesión",
  responses: { 200: { description: "Sesión vigente", content: usuarioJson } },
});

export function registrarRutasAcceso<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  app.use("/api/acceso/*", soloDireccionAdmin<Env>());
  app.use("/api/acceso/sesion", exigirSesionAdmin<Env>());

  app.openapi(rutaIngresar, async (c) => {
    const { correo, clave } = c.req.valid("json");
    const { token, venceEn, usuario } = await iniciarSesion({ correo, clave, ip: c.get("ip") }, c.get("deps"));

    setCookie(c, COOKIE_SESION, token, {
      httpOnly: true,
      secure: c.get("cookieSegura"),
      sameSite: "Lax",
      path: "/",
      expires: venceEn,
    });

    return c.json(usuario, 200);
  });

  app.openapi(rutaSalir, async (c) => {
    await cerrarSesion(getCookie(c, COOKIE_SESION), c.get("deps"));
    deleteCookie(c, COOKIE_SESION, { path: "/" });

    return c.body(null, 204);
  });

  app.openapi(rutaSesion, (c) => {
    const { nombre, correo } = c.get("usuario");

    return c.json({ nombre, correo }, 200);
  });
}
