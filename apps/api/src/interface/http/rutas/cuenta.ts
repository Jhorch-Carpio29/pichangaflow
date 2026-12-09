import { createRoute, type OpenAPIHono } from "@hono/zod-openapi";
import {
  esquemaCambioClave,
  esquemaCambioCorreo,
  esquemaCambioPerfil,
  esquemaComplejoCliente,
  esquemaEliminarCuenta,
  esquemaFiltrosHistorial,
  esquemaHistorial,
  esquemaPerfil,
} from "@pichangaflow/shared";
import { getCookie } from "hono/cookie";
import { z } from "zod";
import {
  cambiarClave,
  eliminarCuenta,
  ErrorConPendientes,
  guardarPerfil,
  marcarFavorito,
  misComplejos,
  misDatos,
  pedirCambioCorreo,
  verHistorial,
  verPerfil,
  type ContextoCuenta,
} from "../../../application/casos-de-uso/cuenta/cuenta";
import type { SesionActual } from "../../../application/casos-de-uso/acceso/sesion";
import type { EntornoApp } from "../contexto";
import { COOKIE_SESION, exigirSesion } from "../middleware/peticion";

const json = <Esquema extends z.ZodType>(descripcion: string, schema: Esquema) => ({ description: descripcion, content: { "application/json": { schema } } });
const cuerpo = <Esquema extends z.ZodType>(schema: Esquema) => ({ body: { content: { "application/json": { schema } } } });
const sinContenido = { 204: { description: "Listo" } };

const contextoDe = ({ usuario, empresa }: SesionActual): ContextoCuenta => ({ usuario, empresa });

const rutaPerfil = createRoute({ method: "get", path: "/api/cuenta/perfil", summary: "Mi perfil", responses: { 200: json("Perfil", esquemaPerfil) } });
const rutaGuardarPerfil = createRoute({
  method: "put",
  path: "/api/cuenta/perfil",
  summary: "Edita nombre, DNI y celular",
  request: cuerpo(esquemaCambioPerfil),
  responses: { 200: json("Perfil", esquemaPerfil) },
});
const rutaCorreo = createRoute({
  method: "post",
  path: "/api/cuenta/correo",
  summary: "Pide cambiar el correo: llega un enlace al correo nuevo",
  request: cuerpo(esquemaCambioCorreo),
  responses: { 202: { description: "Enlace enviado" } },
});
const rutaClave = createRoute({ method: "put", path: "/api/cuenta/clave", summary: "Cambia la contraseña", request: cuerpo(esquemaCambioClave), responses: sinContenido });
const rutaHistorial = createRoute({
  method: "get",
  path: "/api/cuenta/historial",
  summary: "Reservas y pagos de todos los complejos",
  request: { query: esquemaFiltrosHistorial },
  responses: { 200: json("Historial", esquemaHistorial) },
});
const rutaComplejos = createRoute({ method: "get", path: "/api/cuenta/complejos", summary: "Mis complejos y favoritos", responses: { 200: json("Complejos", z.array(esquemaComplejoCliente)) } });
const parametroEmpresa = z.object({ empresaId: z.uuid() });
const rutaMarcarFavorito = createRoute({ method: "put", path: "/api/cuenta/favoritos/{empresaId}", summary: "Marca un favorito", request: { params: parametroEmpresa }, responses: sinContenido });
const rutaQuitarFavorito = createRoute({ method: "delete", path: "/api/cuenta/favoritos/{empresaId}", summary: "Quita un favorito", request: { params: parametroEmpresa }, responses: sinContenido });
const rutaMisDatos = createRoute({ method: "get", path: "/api/cuenta/mis-datos", summary: "Descarga todos mis datos (Ley 29733)", responses: { 200: { description: "JSON" } } });
const rutaEliminar = createRoute({ method: "post", path: "/api/cuenta/eliminar", summary: "Elimina mi cuenta", request: cuerpo(esquemaEliminarCuenta), responses: sinContenido });

/** Cuenta del cliente: una para todos los complejos (M10). */
export function registrarRutasCuenta<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  app.use("/api/cuenta/*", exigirSesion<Env>());
  app.use("/api/cuenta/*", async (c, siguiente) => {
    await siguiente();
    c.header("cache-control", "no-store");
  });

  app.openapi(rutaPerfil, async (c) => c.json(await verPerfil(contextoDe(c.get("sesion")), c.get("deps")), 200));
  app.openapi(rutaGuardarPerfil, async (c) => c.json(await guardarPerfil(c.req.valid("json"), contextoDe(c.get("sesion")), c.get("deps")), 200));
  app.openapi(rutaCorreo, async (c) => {
    await pedirCambioCorreo(c.req.valid("json"), contextoDe(c.get("sesion")), c.get("direccionDe"), c.get("deps"));
    return c.body(null, 202);
  });
  app.openapi(rutaClave, async (c) => {
    const deps = c.get("deps");
    const hashSesion = await deps.tokens.huella(getCookie(c, COOKIE_SESION) ?? "");
    await cambiarClave(c.req.valid("json"), { ...contextoDe(c.get("sesion")), hashSesion }, deps);
    return c.body(null, 204);
  });
  app.openapi(rutaHistorial, async (c) => c.json(await verHistorial(c.req.valid("query"), contextoDe(c.get("sesion")), c.get("deps")), 200));
  app.openapi(rutaComplejos, async (c) => c.json(await misComplejos(contextoDe(c.get("sesion")), c.get("direccionDe"), c.get("deps")), 200));
  app.openapi(rutaMarcarFavorito, async (c) => {
    await marcarFavorito(c.req.valid("param").empresaId, true, contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });
  app.openapi(rutaQuitarFavorito, async (c) => {
    await marcarFavorito(c.req.valid("param").empresaId, false, contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });
  app.openapi(rutaMisDatos, async (c) => {
    const datos = await misDatos(contextoDe(c.get("sesion")), c.get("deps"));
    c.header("content-disposition", `attachment; filename="mis-datos-pichangaflow-${datos.generadoEn.slice(0, 10)}.json"`);
    return c.json(datos, 200);
  });
  app.openapi(rutaEliminar, async (c) => {
    try {
      await eliminarCuenta(c.req.valid("json"), contextoDe(c.get("sesion")), c.get("deps"));
    } catch (error) {
      if (error instanceof ErrorConPendientes) return c.json({ codigo: error.codigo, mensaje: error.message, pendientes: error.pendientes }, 409);
      throw error;
    }
    return c.body(null, 204);
  });
}
