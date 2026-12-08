import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import { esquemaAnulacionVenta, esquemaNuevaVenta, esquemaVenta } from "@pichangaflow/shared";
import type { SesionActual } from "../../../application/casos-de-uso/acceso/sesion";
import { anularVenta, vender, ventasDelTurno } from "../../../application/casos-de-uso/tienda/ventas";
import type { Empresa } from "../../../domain/empresa/empresa";
import type { EntornoApp } from "../contexto";
import { exigirSesion } from "../middleware/peticion";
import { CAJA } from "./caja";

const json = <Esquema extends z.ZodType>(descripcion: string, schema: Esquema) => ({ description: descripcion, content: { "application/json": { schema } } });

/** El middleware garantiza que el personal llega con su empresa. */
const contextoDe = (sesion: SesionActual) => ({ empresa: sesion.empresa as Empresa, usuario: sesion.usuario, rol: sesion.rol });

const rutaVender = createRoute({
  method: "post",
  path: "/api/ventas",
  summary: "Cobra el carrito en el turno de quien vende; repetir con el mismo id no vende dos veces",
  request: { body: { content: { "application/json": { schema: esquemaNuevaVenta } } } },
  responses: { 201: json("Venta cobrada", esquemaVenta) },
});

const rutaListar = createRoute({
  method: "get",
  path: "/api/ventas",
  summary: "Ventas de un turno (sin turno: el abierto de quien pide)",
  request: { query: z.object({ turno: z.uuid().optional() }) },
  responses: { 200: json("Ventas", z.array(esquemaVenta)) },
});

const rutaAnular = createRoute({
  method: "post",
  path: "/api/ventas/{id}/anular",
  summary: "El admin anula una venta de un turno abierto: vuelve el stock y sale de lo esperado",
  request: { params: z.object({ id: z.uuid() }), body: { content: { "application/json": { schema: esquemaAnulacionVenta } } } },
  responses: { 200: json("Venta anulada", esquemaVenta) },
});

/** La tienda (FR-017, FR-018): venden el cajero y el admin, cada uno en su turno. */
export function registrarRutasVentas<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  for (const ruta of ["/api/ventas", "/api/ventas/*"]) app.use(ruta, exigirSesion<Env>(CAJA));

  app.openapi(rutaVender, async (c) => c.json(await vender(c.req.valid("json"), contextoDe(c.get("sesion")), c.get("deps")), 201));

  app.openapi(rutaAnular, async (c) => c.json(await anularVenta(c.req.valid("param").id, c.req.valid("json"), contextoDe(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaListar, async (c) => c.json(await ventasDelTurno(c.req.valid("query").turno, contextoDe(c.get("sesion")), c.get("deps")), 200));
}
