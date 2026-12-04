import type { OpenAPIHono } from "@hono/zod-openapi";
import { obtenerEmpresaActual } from "../../../application/casos-de-uso/empresas/consultar-empresas";
import type { EntornoApp } from "../contexto";

/**
 * Conexión en vivo (WebSocket) a la sala de la empresa del subdominio. Es pública: la página del
 * complejo también escucha. Por eso la sala solo envía avisos sin datos personales.
 */
export function registrarRutaEnVivo<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  app.get("/api/en-vivo", async (c) => {
    if (c.req.header("upgrade")?.toLowerCase() !== "websocket") {
      return c.json({ codigo: "datos_invalidos", mensaje: "Esta dirección solo acepta conexiones en vivo." }, 426);
    }

    const empresa = await obtenerEmpresaActual(c.get("subdominio"), c.get("deps"));
    return c.get("deps").sala.conectar(empresa.id, c.req.raw);
  });
}
