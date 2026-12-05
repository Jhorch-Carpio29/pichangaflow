import { createRoute, z, type OpenAPIHono } from "@hono/zod-openapi";
import {
  esquemaCategoria,
  esquemaDatosProducto,
  esquemaInventario,
  esquemaMovimientoInventario,
  esquemaNuevoMovimientoInventario,
  esquemaNuevoProducto,
  esquemaProducto,
  esquemaProductos,
} from "@pichangaflow/shared";
import { exigirRol, type SesionActual } from "../../../application/casos-de-uso/acceso/sesion";
import { historialInventario, moverInventario, verInventario } from "../../../application/casos-de-uso/tienda/inventario";
import {
  cambiarEstadoProducto,
  cambiarFotoProducto,
  crearProducto,
  editarProducto,
  listarProductos,
  productoPorCodigo,
} from "../../../application/casos-de-uso/tienda/productos";
import type { Empresa } from "../../../domain/empresa/empresa";
import { ErrorDeNegocio } from "../../../domain/errores";
import type { EntornoApp } from "../contexto";
import { exigirSesion } from "../middleware/peticion";
import { CAJA } from "./caja";

const ADMIN = ["admin_empresa"] as const;

const json = <Esquema extends z.ZodType>(descripcion: string, schema: Esquema) => ({ description: descripcion, content: { "application/json": { schema } } });
const cuerpo = <Esquema extends z.ZodType>(schema: Esquema) => ({ body: { content: { "application/json": { schema } } } });
const parametroId = z.object({ id: z.uuid() });

/** El middleware garantiza que el personal llega con su empresa. */
const contextoDe = (sesion: SesionActual) => ({ empresa: sesion.empresa as Empresa, usuario: sesion.usuario, rol: sesion.rol });

/** Cambiar el catálogo o el stock es solo del admin (FR-014). */
function delAdmin(sesion: SesionActual) {
  exigirRol(sesion, ADMIN);
  return contextoDe(sesion);
}

const rutaListar = createRoute({
  method: "get",
  path: "/api/productos",
  summary: "Productos por categoría o búsqueda; el cajero ve solo los activos",
  request: { query: z.object({ categoria: esquemaCategoria.optional(), buscar: z.string().trim().max(80).optional() }) },
  responses: { 200: json("Productos", esquemaProductos) },
});

const rutaPorCodigo = createRoute({
  method: "get",
  path: "/api/productos/codigo/{codigo}",
  summary: "El producto activo con ese código (lector de barras)",
  request: { params: z.object({ codigo: z.string().max(32) }) },
  responses: { 200: json("Producto", esquemaProducto) },
});

const rutaCrear = createRoute({
  method: "post",
  path: "/api/productos",
  summary: "Crea un producto con su stock inicial",
  request: cuerpo(esquemaNuevoProducto),
  responses: { 201: json("Producto creado", esquemaProducto) },
});

const rutaEditar = createRoute({
  method: "put",
  path: "/api/productos/{id}",
  summary: "Cambia los datos del producto (no el stock)",
  request: { params: parametroId, ...cuerpo(esquemaDatosProducto) },
  responses: { 200: json("Producto", esquemaProducto) },
});

const rutaEstado = createRoute({
  method: "put",
  path: "/api/productos/{id}/estado",
  summary: "Activa o desactiva el producto",
  request: { params: parametroId, ...cuerpo(z.object({ activo: z.boolean() })) },
  responses: { 204: { description: "Cambiado" } },
});

const rutaInventario = createRoute({
  method: "get",
  path: "/api/inventario",
  summary: "Stock, valor y agotados, con filtro por categoría",
  request: { query: z.object({ categoria: esquemaCategoria.optional() }) },
  responses: { 200: json("Inventario", esquemaInventario) },
});

const rutaMover = createRoute({
  method: "post",
  path: "/api/productos/{id}/movimientos",
  summary: "Entrada de mercadería o ajuste con motivo",
  request: { params: parametroId, ...cuerpo(esquemaNuevoMovimientoInventario) },
  responses: { 201: json("Producto con el stock nuevo", esquemaProducto) },
});

const rutaHistorial = createRoute({
  method: "get",
  path: "/api/productos/{id}/movimientos",
  summary: "Historial de stock, del más reciente al más antiguo",
  request: { params: parametroId },
  responses: { 200: json("Movimientos", z.array(esquemaMovimientoInventario)) },
});

/** Productos e inventario (FR-014 a FR-016, FR-019). El cajero solo consulta lo que vende. */
export function registrarRutasProductos<Env extends object>(app: OpenAPIHono<EntornoApp<Env>>) {
  for (const ruta of ["/api/productos", "/api/productos/*"]) app.use(ruta, exigirSesion<Env>(CAJA));
  app.use("/api/inventario", exigirSesion<Env>(ADMIN));

  app.openapi(rutaListar, async (c) => c.json(await listarProductos(c.req.valid("query"), contextoDe(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaPorCodigo, async (c) => c.json(await productoPorCodigo(c.req.valid("param").codigo, contextoDe(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaCrear, async (c) => c.json(await crearProducto(c.req.valid("json"), delAdmin(c.get("sesion")), c.get("deps")), 201));

  app.openapi(rutaEditar, async (c) => c.json(await editarProducto(c.req.valid("param").id, c.req.valid("json"), delAdmin(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaEstado, async (c) => {
    await cambiarEstadoProducto(c.req.valid("param").id, c.req.valid("json").activo, delAdmin(c.get("sesion")), c.get("deps"));
    return c.body(null, 204);
  });

  // La foto llega como bytes en el cuerpo, ya reducida por el navegador.
  app.put("/api/productos/:id/foto", async (c) => {
    const contexto = delAdmin(c.get("sesion"));
    const parametro = parametroId.safeParse({ id: c.req.param("id") });
    if (!parametro.success) throw new ErrorDeNegocio("recurso_no_encontrado", "No encontramos ese producto.");
    return c.json(await cambiarFotoProducto(parametro.data.id, new Uint8Array(await c.req.arrayBuffer()), contexto, c.get("deps")), 200);
  });

  app.openapi(rutaInventario, async (c) => c.json(await verInventario(c.req.valid("query").categoria, contextoDe(c.get("sesion")), c.get("deps")), 200));

  app.openapi(rutaMover, async (c) => c.json(await moverInventario(c.req.valid("param").id, c.req.valid("json"), delAdmin(c.get("sesion")), c.get("deps")), 201));

  app.openapi(rutaHistorial, async (c) => c.json(await historialInventario(c.req.valid("param").id, delAdmin(c.get("sesion")), c.get("deps")), 200));
}
