import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { esquemaFoto, esquemaMarca, esquemaOrdenFotos, esquemaPerfilComplejo, esquemaPerfilCompleto } from "@pichangaflow/shared";
import type { Context } from "hono";
import type { SesionActual } from "../../../application/casos-de-uso/acceso/sesion";
import {
  agregarFoto,
  cambiarColor,
  cambiarLogo,
  guardarPerfil,
  obtenerPerfil,
  ordenarFotos,
  quitarFoto,
  quitarLogo,
} from "../../../application/casos-de-uso/complejo/perfil";
import type { Empresa } from "../../../domain/empresa/empresa";
import type { EntornoApp } from "../contexto";
import { exigirSesion } from "../middleware/peticion";

/** El middleware garantiza que el Admin de empresa siempre llega con su empresa. */
const contextoDe = (sesion: SesionActual) => ({
  empresa: sesion.empresa as Empresa,
  usuario: sesion.usuario,
});

/** Las imágenes llegan como bytes en el cuerpo, ya reducidas por el navegador. */
async function bytesDe<Env extends object>(c: Context<EntornoApp<Env>>) {
  return new Uint8Array(await c.req.arrayBuffer());
}

const rutaPerfil = createRoute({
  method: "get",
  path: "/api/complejo/perfil",
  summary: "Perfil, marca y fotos del complejo",
  responses: {
    200: {
      description: "Perfil",
      content: { "application/json": { schema: esquemaPerfilCompleto } },
    },
  },
});

const rutaGuardarPerfil = createRoute({
  method: "put",
  path: "/api/complejo/perfil",
  summary: "Guarda el perfil público",
  request: {
    body: {
      content: { "application/json": { schema: esquemaPerfilComplejo } },
    },
  },
  responses: { 204: { description: "Guardado" } },
});

const rutaMarca = createRoute({
  method: "put",
  path: "/api/complejo/marca",
  summary: "Cambia el color de la marca; si es muy claro, lo oscurece",
  request: {
    body: { content: { "application/json": { schema: esquemaMarca } } },
  },
  responses: {
    200: {
      description: "Color guardado",
      content: {
        "application/json": {
          schema: z.object({ colorMarca: z.string(), ajustado: z.boolean() }),
        },
      },
    },
  },
});

const rutaOrdenFotos = createRoute({
  method: "put",
  path: "/api/complejo/fotos/orden",
  summary: "Ordena las fotos del complejo",
  request: {
    body: { content: { "application/json": { schema: esquemaOrdenFotos } } },
  },
  responses: { 204: { description: "Ordenadas" } },
});

const rutaQuitarFoto = createRoute({
  method: "delete",
  path: "/api/complejo/fotos/{id}",
  summary: "Quita una foto del complejo",
  request: { params: z.object({ id: z.uuid() }) },
  responses: { 204: { description: "Quitada" } },
});

export function registrarRutasComplejo<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  app.use("/api/complejo/*", exigirSesion<Env>(["admin_empresa"]));

  app.openapi(rutaPerfil, async (c) => c.json(await obtenerPerfil(c.get("sesion").empresa as Empresa, c.get("deps")), 200));

  app.openapi(rutaGuardarPerfil, async (c) => {
    await guardarPerfil(c.req.valid("json"), contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });

  app.openapi(rutaMarca, async (c) => c.json(await cambiarColor(c.req.valid("json").colorMarca, contextoDe(c.get("sesion")), c.get("deps")), 200));

  // Subidas de imágenes: el cuerpo son los bytes de la imagen, por eso no pasan por zod.
  app.put("/api/complejo/logo", async (c) => c.json(await cambiarLogo(await bytesDe(c), contextoDe(c.get("sesion")), c.get("deps")), 200));

  app.delete("/api/complejo/logo", async (c) => {
    await quitarLogo(contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });

  app.post("/api/complejo/fotos", async (c) => {
    const foto = await agregarFoto(await bytesDe(c), contextoDe(c.get("sesion")), c.get("deps"));
    return c.json(esquemaFoto.parse(foto), 201);
  });

  app.openapi(rutaOrdenFotos, async (c) => {
    await ordenarFotos(c.req.valid("json").ids, contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });

  app.openapi(rutaQuitarFoto, async (c) => {
    await quitarFoto(c.req.valid("param").id, contextoDe(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });
}
