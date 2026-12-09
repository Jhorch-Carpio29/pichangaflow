import { createRoute, type OpenAPIHono } from "@hono/zod-openapi";
import { esquemaEmpresaPublica, esquemaErrorApi } from "@pichangaflow/shared";
import { obtenerEmpresaActual } from "../../../application/casos-de-uso/empresas/consultar-empresas";
import { urlDeArchivo } from "../../../domain/complejo/imagenes";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { EntornoApp } from "../contexto";

const rutaEmpresaActual = createRoute({
  method: "get",
  path: "/api/empresa-actual",
  summary: "Devuelve la empresa del subdominio",
  responses: {
    200: { description: "Empresa activa", content: { "application/json": { schema: esquemaEmpresaPublica } } },
    503: { description: "Fallo temporal", content: { "application/json": { schema: esquemaErrorApi } } },
  },
});

export function registrarRutaEmpresaActual<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  app.openapi(rutaEmpresaActual, async (c) => {
    try {
      const { id, nombre, subdominio, colorMarca, logoClave } = await obtenerEmpresaActual(c.get("subdominio"), c.get("deps"));
      return c.json({ id, nombre, subdominio, colorMarca, logoUrl: urlDeArchivo(logoClave) }, 200);
    } catch (error) {
      if (error instanceof ErrorDeNegocio) throw error;

      console.error(error);
      // Un fallo temporal no debe verse como "complejo no encontrado".
      return c.json({ codigo: "servicio_no_disponible", mensaje: "No pudimos cargar este complejo. Vuelve a intentarlo en unos minutos." }, 503);
    }
  });
}
